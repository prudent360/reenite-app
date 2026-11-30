<?php

namespace Tests\Feature\Auth;

use App\Enums\Role;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PragmaRX\Google2FA\Google2FA;
use Tests\TestCase;

class TwoFactorTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
    }

    private function admin(): User
    {
        return User::factory()->staff()->create(['password' => 'secret-password'])->assignRole(Role::SuperAdmin->value);
    }

    private function code(User $user, int $stepsAhead = 0): string
    {
        $google2fa = new Google2FA;

        return $google2fa->oathTotp((string) $user->refresh()->two_factor_secret, $google2fa->getTimestamp() + $stepsAhead);
    }

    /**
     * @return list<string> recovery codes
     */
    private function enable(User $user): array
    {
        $this->actingAs($user)->postJson('/api/v1/profile/two-factor', ['password' => 'secret-password'])
            ->assertOk()
            ->assertJsonStructure(['data' => ['secret', 'otpauth_url']]);

        return $this->actingAs($user)->postJson('/api/v1/profile/two-factor/confirm', ['code' => $this->code($user)])
            ->assertOk()
            ->assertJsonPath('user.two_factor_enabled', true)
            ->json('recovery_codes');
    }

    public function test_sign_in_asks_for_the_app_code_after_the_password(): void
    {
        $admin = $this->admin();
        $this->enable($admin);

        $challenge = $this->postJson('/api/v1/auth/login', ['email' => $admin->email, 'password' => 'secret-password'])
            ->assertOk()
            ->assertJsonPath('two_factor', true)
            ->assertJsonMissingPath('token')
            ->json('challenge');

        $this->postJson('/api/v1/auth/two-factor-challenge', ['challenge' => $challenge, 'code' => '000000'])->assertJsonValidationErrors('code');
        // The setup code can't be used twice, so sign in with the next one (a phone clock a little ahead).
        $code = $this->code($admin, 1);
        $this->postJson('/api/v1/auth/two-factor-challenge', ['challenge' => $challenge, 'code' => $code])
            ->assertOk()
            ->assertJsonStructure(['token', 'user']);

        // The same code can't be used again.
        $this->postJson('/api/v1/auth/two-factor-challenge', ['challenge' => $challenge, 'code' => $code])->assertJsonValidationErrors('code');
    }

    public function test_recovery_codes_work_once_and_challenges_expire(): void
    {
        $admin = $this->admin();
        $recovery = $this->enable($admin);
        $this->assertCount(8, $recovery);

        $challenge = $this->postJson('/api/v1/auth/login', ['email' => $admin->email, 'password' => 'secret-password'])->json('challenge');
        $this->postJson('/api/v1/auth/two-factor-challenge', ['challenge' => $challenge, 'recovery_code' => strtoupper($recovery[0])])->assertOk();
        $this->postJson('/api/v1/auth/two-factor-challenge', ['challenge' => $challenge, 'recovery_code' => $recovery[0]])->assertJsonValidationErrors('recovery_code');

        $this->travel(11)->minutes();
        $this->postJson('/api/v1/auth/two-factor-challenge', ['challenge' => $challenge, 'recovery_code' => $recovery[1]])
            ->assertJsonPath('errors.code.0', 'This sign-in has expired. Please enter your email and password again.');
        $this->postJson('/api/v1/auth/two-factor-challenge', ['challenge' => 'forged', 'code' => '123456'])->assertJsonValidationErrors('code');
    }

    public function test_five_wrong_codes_lock_the_account_for_a_while(): void
    {
        $admin = $this->admin();
        $this->enable($admin);
        $challenge = $this->postJson('/api/v1/auth/login', ['email' => $admin->email, 'password' => 'secret-password'])->json('challenge');

        foreach (range(1, 5) as $attempt) {
            $this->postJson('/api/v1/auth/two-factor-challenge', ['challenge' => $challenge, 'recovery_code' => "wrong-{$attempt}"]);
        }
        $this->postJson('/api/v1/auth/two-factor-challenge', ['challenge' => $challenge, 'code' => $this->code($admin, 1)])
            ->assertJsonValidationErrors('code')
            ->assertJsonPath('errors.code.0', fn (string $message) => str_starts_with($message, 'Too many wrong codes'));
    }

    public function test_admins_can_require_it_for_staff_and_reset_it_for_someone(): void
    {
        $admin = $this->admin();
        $frontDesk = User::factory()->staff()->create(['password' => 'secret-password'])->assignRole(Role::FrontDesk->value);

        // Requiring it before having it yourself would lock you out.
        $this->actingAs($admin)->putJson('/api/v1/admin/settings/security', ['require_staff_two_factor' => true])->assertUnprocessable();
        $this->enable($admin);
        $this->actingAs($admin)->putJson('/api/v1/admin/settings/security', ['require_staff_two_factor' => true])->assertOk();

        $this->actingAs($frontDesk)->getJson('/api/v1/auth/me')->assertJsonPath('data.must_set_up_two_factor', true);
        $this->actingAs($frontDesk)->getJson('/api/v1/admin/bookings')
            ->assertForbidden()
            ->assertJsonPath('code', 'two_factor_setup_required');

        $this->enable($frontDesk);
        $this->actingAs($frontDesk)->getJson('/api/v1/admin/bookings')->assertOk();
        $this->actingAs($frontDesk)->deleteJson('/api/v1/profile/two-factor', ['password' => 'secret-password'])->assertUnprocessable();

        $this->actingAs($admin)->deleteJson("/api/v1/admin/settings/security/staff/{$frontDesk->id}/two-factor")->assertOk();
        $this->assertFalse($frontDesk->refresh()->hasTwoFactor());
        $this->actingAs($admin)->getJson('/api/v1/admin/settings/security')->assertJsonFragment(['id' => $frontDesk->id, 'two_factor_enabled' => false]);
    }

    public function test_the_secret_never_leaves_setup_and_is_stored_encrypted(): void
    {
        $admin = $this->admin();
        $this->enable($admin);

        $this->actingAs($admin)->getJson('/api/v1/auth/me')
            ->assertJsonMissingPath('data.two_factor_secret')
            ->assertJsonMissingPath('data.two_factor_recovery_codes');
        $raw = (string) \DB::table('users')->where('id', $admin->id)->value('two_factor_secret');
        $this->assertNotSame($admin->two_factor_secret, $raw);

        $this->actingAs($admin)->postJson('/api/v1/profile/two-factor', ['password' => 'wrong'])->assertJsonValidationErrors('password');
    }
}
