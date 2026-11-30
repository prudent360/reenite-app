<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

class PhoneVerificationTest extends TestCase
{
    use RefreshDatabase;

    private ?string $lastCode = null;

    protected function setUp(): void
    {
        parent::setUp();

        Http::preventStrayRequests();
        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        Http::fake(['bulksmsnigeria.com/api/v2/sms' => function (Request $request) {
            preg_match('/code is (\d{6})/', $request['body'], $match);
            $this->lastCode = $match[1] ?? null;

            return Http::response(['status' => 'success', 'data' => ['message_id' => 'm1']]);
        }]);
    }

    private function enableSms(): void
    {
        $admin = User::factory()->staff()->create()->assignRole(Role::SuperAdmin->value);
        $this->actingAs($admin)->putJson('/api/v1/admin/settings/sms', ['enabled' => true, 'api_token' => 'token', 'sender_id' => 'Reenite', 'events' => []])->assertOk();
    }

    public function test_customers_verify_their_phone_with_a_texted_code(): void
    {
        $this->enableSms();
        $customer = User::factory()->create(['phone' => '0803 123 4567', 'phone_verified_at' => null]);

        $this->actingAs($customer)->getJson('/api/v1/auth/me')->assertJsonPath('data.phone_verified', false)->assertJsonPath('data.can_verify_phone', true);
        $this->actingAs($customer)->postJson('/api/v1/profile/phone/code')->assertOk()->assertJsonPath('resend_in', 60);

        Http::assertSent(fn (Request $request) => $request['to'] === '2348031234567' && str_contains($request['body'], 'verification code'));
        $this->assertNotNull($this->lastCode);

        $this->actingAs($customer)->postJson('/api/v1/profile/phone/verify', ['code' => $this->lastCode])
            ->assertOk()
            ->assertJsonPath('user.phone_verified', true);
        $this->assertNotNull($customer->refresh()->phone_verified_at);
    }

    public function test_wrong_codes_run_out_and_a_new_number_needs_verifying_again(): void
    {
        $this->enableSms();
        $customer = User::factory()->create(['phone' => '08031234567', 'phone_verified_at' => null]);
        $this->actingAs($customer)->postJson('/api/v1/profile/phone/code')->assertOk();
        $wrong = $this->lastCode === '000000' ? '111111' : '000000';

        foreach (range(1, 4) as $attempt) {
            $this->actingAs($customer)->postJson('/api/v1/profile/phone/verify', ['code' => $wrong])->assertJsonValidationErrors('code');
        }
        $this->actingAs($customer)->postJson('/api/v1/profile/phone/verify', ['code' => $wrong])
            ->assertJsonPath('errors.code.0', 'Too many wrong codes. Send a new one.');
        // The right code no longer works once the attempts are used up.
        $this->actingAs($customer)->postJson('/api/v1/profile/phone/verify', ['code' => $this->lastCode])->assertJsonValidationErrors('code');

        $customer->forceFill(['phone_verified_at' => now()])->save();
        $this->actingAs($customer)->putJson('/api/v1/profile', ['name' => $customer->name, 'phone' => '08039999999'])->assertOk();
        $this->assertNull($customer->refresh()->phone_verified_at);
    }

    public function test_codes_are_not_resent_within_a_minute_or_when_sms_is_off(): void
    {
        $customer = User::factory()->create(['phone' => '08031234567', 'phone_verified_at' => null]);
        $this->actingAs($customer)->postJson('/api/v1/profile/phone/code')->assertJsonValidationErrors('phone');
        $this->actingAs($customer)->getJson('/api/v1/auth/me')->assertJsonPath('data.can_verify_phone', false);

        $this->enableSms();
        $this->actingAs($customer)->postJson('/api/v1/profile/phone/code')->assertOk();
        $this->actingAs($customer)->postJson('/api/v1/profile/phone/code')->assertJsonValidationErrors('phone');

        $this->travel(61)->seconds();
        $this->actingAs($customer)->postJson('/api/v1/profile/phone/code')->assertOk();
        Http::assertSentCount(2);
    }
}
