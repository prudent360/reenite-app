<?php

namespace Tests\Feature\Notifications;

use App\Enums\EmailTemplateKey;
use App\Enums\Role;
use App\Models\Booking;
use App\Models\Setting;
use App\Models\User;
use App\Notifications\BookingNotification;
use App\Notifications\Channels\SmsChannel;
use App\Support\Sms;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Tests\TestCase;

class SmsTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        Http::preventStrayRequests();
        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        $this->admin = User::factory()->staff()->create()->assignRole(Role::SuperAdmin->value);
    }

    /**
     * @param  list<string>  $events
     */
    private function configure(array $events = ['booking_confirmed']): void
    {
        $this->actingAs($this->admin)->putJson('/api/v1/admin/settings/sms', [
            'enabled' => true,
            'api_token' => 'bsng-secret-token',
            'sender_id' => 'Reenite',
            'events' => $events,
        ])->assertOk();
    }

    private function sent(): array
    {
        return ['status' => 'success', 'code' => 'BSNG-0000', 'message' => 'Message sent successfully', 'data' => ['message_id' => 'msg-1']];
    }

    public function test_admins_save_settings_without_the_token_ever_coming_back(): void
    {
        Http::fake(['bulksmsnigeria.com/api/v2/balance' => Http::response(['data' => ['status' => 'success'], 'balance' => ['total_balance' => 9884.24, 'sms_wallet' => '5.01']])]);
        $this->actingAs($this->admin)->putJson('/api/v1/admin/settings/sms', ['enabled' => true, 'sender_id' => 'Reenite', 'events' => []])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Enter the API token to turn SMS on.');
        $this->actingAs($this->admin)->putJson('/api/v1/admin/settings/sms', ['enabled' => false, 'sender_id' => 'Reenite Business', 'events' => ['staff_new_booking']])
            ->assertJsonValidationErrors(['sender_id', 'events.0']);

        $this->configure(['booking_confirmed', 'booking_cancelled']);

        $this->actingAs($this->admin)->getJson('/api/v1/admin/settings/sms')
            ->assertOk()
            ->assertJsonPath('data.configured', true)
            ->assertJsonPath('data.api_token_set', true)
            ->assertJsonPath('data.sender_id', 'Reenite')
            ->assertJsonMissingPath('data.api_token')
            ->assertJsonFragment(['key' => 'booking_cancelled', 'enabled' => true])
            ->assertJsonFragment(['key' => 'booking_ended', 'enabled' => false])
            ->assertJsonPath('data.balance.total', 9884.24)
            ->assertJsonPath('data.balance.low', false)
            ->assertJsonMissing(['key' => 'customer_message']);
        $this->assertStringNotContainsString('bsng-secret-token', (string) Setting::where('key', 'sms.api_token')->value('value'));
    }

    public function test_confirmed_bookings_text_the_customer_with_their_check_in_code(): void
    {
        Http::fake(['bulksmsnigeria.com/*' => Http::response($this->sent())]);
        $this->configure();
        $customer = User::factory()->create(['name' => 'Ada Obi', 'phone' => '0803 123 4567']);
        $booking = Booking::factory()->for($customer)->create(['check_in_code' => 'K7Q2MX']);

        $customer->notify(new BookingNotification(EmailTemplateKey::BookingConfirmed, $booking));

        Http::assertSent(fn (Request $request) => $request->url() === 'https://www.bulksmsnigeria.com/api/v2/sms'
            && $request->hasHeader('Authorization', 'Bearer bsng-secret-token')
            && $request['to'] === '2348031234567'
            && $request['from'] === 'Reenite'
            && str_contains($request['body'], 'Hi Ada,')
            && str_contains($request['body'], 'Check-in code: K7Q2MX')
            && ! str_contains($request['body'], '{{'));
    }

    public function test_nothing_is_sent_for_switched_off_events_customers_without_a_phone_or_when_sms_is_off(): void
    {
        Http::fake();
        $this->configure(['booking_confirmed']);
        $withPhone = User::factory()->create(['phone' => '08031234567']);
        $withoutPhone = User::factory()->create(['phone' => null]);
        $booking = Booking::factory()->for($withPhone)->create();

        $this->assertContains(SmsChannel::class, (new BookingNotification(EmailTemplateKey::BookingConfirmed, $booking))->via($withPhone));
        $this->assertNotContains(SmsChannel::class, (new BookingNotification(EmailTemplateKey::BookingReminder, $booking))->via($withPhone));
        $this->assertNotContains(SmsChannel::class, (new BookingNotification(EmailTemplateKey::BookingConfirmed, $booking))->via($withoutPhone));

        $this->actingAs($this->admin)->putJson('/api/v1/admin/settings/sms', ['enabled' => false, 'sender_id' => 'Reenite', 'events' => ['booking_confirmed']])->assertOk();
        $this->assertNotContains(SmsChannel::class, (new BookingNotification(EmailTemplateKey::BookingConfirmed, $booking))->via($withPhone));
        Http::assertNothingSent();
    }

    public function test_sensible_events_are_on_until_an_admin_changes_them(): void
    {
        $this->assertSame(
            ['booking_confirmed', 'booking_ended', 'booking_cancelled', 'booking_rescheduled', 'invoice_reminder', 'order_completed', 'mail_received', 'compliance_overdue', 'appointment_starting_soon', 'waitlist_spot_open'],
            app(Sms::class)->enabledEvents(),
        );
    }

    public function test_every_sms_text_only_uses_placeholders_its_event_fills(): void
    {
        foreach (EmailTemplateKey::cases() as $key) {
            if ($key->smsText() === null) {
                continue;
            }
            preg_match_all('/\{\{\s*([a-z_]+)\s*\}\}/', $key->smsText(), $matches);
            $this->assertSame([], array_diff($matches[1], array_keys($key->placeholders())), "{$key->value} uses a placeholder it doesn't have.");
        }
    }

    public function test_a_low_or_unreadable_balance_is_shown_not_thrown(): void
    {
        Http::fake(['bulksmsnigeria.com/api/v2/balance' => Http::sequence()
            ->push(['data' => ['status' => 'success'], 'balance' => ['total_balance' => 150, 'sms_wallet' => '0.00']])
            ->push(['status' => 'error', 'error' => ['message' => 'Unauthenticated']], 401)
            ->push(['data' => ['status' => 'success'], 'balance' => ['total_balance' => 150, 'sms_wallet' => '0.00']])]);
        $this->configure();

        $this->actingAs($this->admin)->getJson('/api/v1/admin/settings/sms')
            ->assertOk()
            ->assertJsonPath('data.balance.low', true);
        $this->actingAs($this->admin)->getJson('/api/v1/admin/settings/sms')
            ->assertOk()
            ->assertJsonPath('data.balance.error', 'Unauthenticated');
    }

    public function test_staff_can_text_customers_from_the_customers_page(): void
    {
        Http::fake(['bulksmsnigeria.com/*' => Http::response($this->sent())]);
        $this->configure([]);
        $ada = User::factory()->create(['name' => 'Ada Obi', 'phone' => '08031234567']);
        $noPhone = User::factory()->create(['phone' => null]);

        $this->actingAs($this->admin)->postJson('/api/v1/admin/customers/bulk/message', ['ids' => [$ada->id, $noPhone->id], 'subject' => 'Closed', 'message' => 'We are closed on Friday.', 'channels' => ['sms']])
            ->assertOk()
            ->assertJsonPath('sms', 1);

        Http::assertSent(fn (Request $request) => str_ends_with($request->url(), '/sms') && $request['body'] === 'Reenite: Hi Ada, We are closed on Friday.');
        Http::assertSentCount(1);
    }

    public function test_staff_can_not_pick_only_sms_before_it_is_set_up(): void
    {
        $customer = User::factory()->create(['phone' => '08031234567']);

        $this->actingAs($this->admin)->postJson('/api/v1/admin/customers/bulk/message', ['ids' => [$customer->id], 'subject' => 'Hi', 'message' => 'Hello', 'channels' => ['sms']])
            ->assertUnprocessable()
            ->assertJsonPath('message', "SMS isn't set up yet. Add your BulkSMS Nigeria details in Settings, SMS.");
    }

    public function test_an_sms_failure_is_logged_and_does_not_throw(): void
    {
        Http::fake(['bulksmsnigeria.com/*' => Http::response(['status' => 'error', 'error' => ['message' => 'Insufficient balance']], 402)]);
        Log::spy();
        $this->configure();
        $customer = User::factory()->create(['phone' => '08031234567']);
        $notification = new BookingNotification(EmailTemplateKey::BookingConfirmed, Booking::factory()->for($customer)->create());

        app(SmsChannel::class)->send($customer, $notification);

        Http::assertSentCount(1);
        Log::shouldHaveReceived('warning')->once()->withArgs(fn (string $message, array $context) => $message === 'SMS not sent' && $context['error'] === 'Insufficient balance');
    }

    public function test_the_test_button_reports_what_bulksms_nigeria_said(): void
    {
        Http::fake(['bulksmsnigeria.com/*' => Http::sequence()
            ->push(['status' => 'error', 'error' => ['message' => 'Invalid API token']], 401)
            ->push($this->sent())]);
        $this->configure();

        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/sms/test', ['to' => '08031234567'])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'BulkSMS Nigeria said: Invalid API token');
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/sms/test', ['to' => '08031234567'])
            ->assertOk();
    }

    public function test_messages_use_plain_characters_every_phone_shows(): void
    {
        $this->assertSame("Refund: NGN 20,000 - it's on its way", Sms::clean("Refund: ₦20,000 –  it’s\non its way"));
    }
}
