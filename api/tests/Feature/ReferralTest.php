<?php

namespace Tests\Feature;

use App\Enums\InvoiceStatus;
use App\Enums\Role;
use App\Events\InvoicePaid;
use App\Models\Coupon;
use App\Models\Invoice;
use App\Models\Referral;
use App\Models\User;
use App\Notifications\ReferralNotification;
use App\Payments\CouponService;
use App\Support\Settings;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class ReferralTest extends TestCase
{
    use RefreshDatabase;

    private User $ada;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        $admin = User::factory()->staff()->create()->assignRole(Role::SuperAdmin->value);
        $this->actingAs($admin)->putJson('/api/v1/admin/settings/referrals', [
            'enabled' => true, 'friend_amount' => 200000, 'referrer_amount' => 300000, 'min_spend' => 1000000, 'expires_days' => 90,
        ])->assertOk();
        $this->ada = User::factory()->create(['name' => 'Ada Obi']);
    }

    private function codeFor(User $user): string
    {
        return $this->actingAs($user)->getJson('/api/v1/referrals')->assertOk()->json('data.code');
    }

    private function signUp(string $email, ?string $code): User
    {
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/v1/auth/register', [
            'name' => 'Bola Ade', 'email' => $email, 'password' => 'Password123!', 'password_confirmation' => 'Password123!', 'referral_code' => $code,
        ])->assertCreated();

        return User::where('email', $email)->firstOrFail();
    }

    private function paidInvoice(User $user, int $paid): Invoice
    {
        return Invoice::factory()->for($user)->create(['status' => InvoiceStatus::Paid, 'total' => $paid, 'amount_paid' => $paid, 'paid_at' => now()]);
    }

    public function test_a_friend_who_signs_up_with_the_code_gets_a_personal_welcome_discount(): void
    {
        Notification::fake();
        $code = $this->codeFor($this->ada);
        $this->assertStringStartsWith('ADA', $code);

        $this->getJson("/api/v1/referrals/{$code}")->assertOk()->assertJsonPath('data.referrer_first_name', 'Ada');

        $bola = $this->signUp('bola@example.com', strtolower($code));

        $this->assertSame($this->ada->id, $bola->referred_by_id);
        $welcome = Coupon::where('user_id', $bola->id)->firstOrFail();
        $this->assertSame(200000, $welcome->discount_value);
        $this->assertSame(1, $welcome->max_uses);
        Notification::assertSentTo($bola, ReferralNotification::class);

        // Only Bola can use it.
        $invoice = Invoice::factory()->for($this->ada)->create(['total' => 2000000, 'subtotal' => 2000000]);
        try {
            app(CouponService::class)->apply($invoice, $welcome->code, $this->ada);
            $this->fail('Someone else used a personal code.');
        } catch (ValidationException $exception) {
            $this->assertSame('This code belongs to another account.', $exception->errors()['code'][0]);
        }
    }

    public function test_the_referrer_is_rewarded_once_when_the_friend_first_pays(): void
    {
        Notification::fake();
        $bola = $this->signUp('bola@example.com', $this->codeFor($this->ada));

        // An invoice a code fully paid isn't real money, so no reward yet.
        InvoicePaid::dispatch($this->paidInvoice($bola, 0));
        $this->assertNull(Referral::first()->rewarded_at);

        InvoicePaid::dispatch($this->paidInvoice($bola, 1500000));
        InvoicePaid::dispatch($this->paidInvoice($bola, 1500000));

        $this->assertNotNull(Referral::first()->rewarded_at);
        $this->assertSame(1, Coupon::where('user_id', $this->ada->id)->count());
        Notification::assertSentToTimes($this->ada, ReferralNotification::class, 1);

        $this->actingAs($this->ada)->getJson('/api/v1/referrals')
            ->assertJsonPath('data.earned', 300000)
            ->assertJsonPath('data.referred.0.name', 'Bola')
            ->assertJsonPath('data.coupons.0.status', 'available');
    }

    public function test_unknown_codes_and_a_switched_off_programme_change_nothing(): void
    {
        $bola = $this->signUp('bola@example.com', 'NOPE1234');
        $this->assertNull($bola->referred_by_id);

        $code = $this->codeFor($this->ada);
        app(Settings::class)->set('referrals.enabled', false);
        $this->getJson("/api/v1/referrals/{$code}")->assertNotFound();
        $cara = $this->signUp('cara@example.com', $code);
        $this->assertNull($cara->referred_by_id);
        $this->assertSame(0, Referral::count());
    }

    public function test_personal_codes_stay_off_the_admin_coupon_list(): void
    {
        $this->signUp('bola@example.com', $this->codeFor($this->ada));
        $admin = User::factory()->staff()->create()->assignRole(Role::SuperAdmin->value);

        $this->actingAs($admin)->getJson('/api/v1/admin/finance/coupons')->assertOk()->assertJsonCount(0, 'data');
        $this->actingAs($admin)->getJson('/api/v1/admin/settings/referrals')->assertJsonPath('data.stats.referred', 1);
    }
}
