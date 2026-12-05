<?php

namespace Tests\Feature\Workspace;

use App\Enums\BookingStatus;
use App\Enums\InvoiceStatus;
use App\Enums\Role;
use App\Models\Booking;
use App\Models\CancellationPolicy;
use App\Models\Location;
use App\Models\Payment;
use App\Models\Space;
use App\Models\SpaceType;
use App\Models\User;
use App\Support\Settings;
use App\Workspace\BookingService;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class StaffBookingTest extends TestCase
{
    use RefreshDatabase;

    private Space $room;

    private User $manager;

    private User $customer;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        // Monday 2 November 2026, 8:00am in Uyo. Open Mon to Sat, 9am to 8pm.
        $this->travelTo('2026-11-02 07:00:00');
        // Staff can add bookings even while online booking is sent to the other site.
        app(Settings::class)->set('workspace.booking_destination', BookingService::DESTINATION_EXTERNAL);

        $location = Location::factory()->create(['name' => 'Reenite Uyo']);
        $policy = CancellationPolicy::factory()->create(['rules' => [['hours_before' => 0, 'refund_percent' => 0]]]);
        $this->room = Space::factory()->for($location)->for(SpaceType::factory()->create(['booking_mode' => SpaceType::EXCLUSIVE]), 'type')->create([
            'name' => 'Meeting Room', 'slug' => 'meeting-room', 'capacity' => 10, 'min_duration_minutes' => 60,
            'min_notice_minutes' => 120, 'advance_booking_days' => 30, 'requires_approval' => true, 'cancellation_policy_id' => $policy->id,
        ]);
        $this->room->rates()->create(['unit' => 'hour', 'price' => 750_000, 'is_active' => true]);

        $this->manager = User::factory()->staff()->create(['name' => 'Ops Manager'])->assignRole(Role::OperationsManager->value);
        $this->customer = User::factory()->create(['name' => 'Ada Obi', 'email' => 'ada@example.com']);
        $this->customer->assignRole(Role::Customer->value);
    }

    /**
     * @return array<string, mixed>
     */
    private function booking(array $overrides = []): array
    {
        return $overrides + [
            'customer_id' => $this->customer->id,
            'space' => 'meeting-room',
            'date' => '2026-11-03',
            'start_time' => '10:00',
            'rate_unit' => 'hour',
            'quantity' => 2,
            'seats' => 4,
            'settlement' => 'cash',
            'notify_customer' => true,
        ];
    }

    public function test_staff_book_for_a_customer_who_paid_cash(): void
    {
        Sanctum::actingAs($this->manager);

        $response = $this->postJson('/api/v1/admin/bookings', $this->booking(['payment_note' => 'Paid at reception']))
            ->assertCreated()
            ->assertJsonPath('data.status', 'confirmed')
            ->assertJsonPath('data.paid_via', 'desk')
            ->assertJsonPath('data.total', 1_500_000)
            ->assertJsonPath('data.created_by', 'Ops Manager')
            ->assertJsonPath('data.customer.id', $this->customer->id);

        $booking = Booking::where('reference', $response->json('data.reference'))->firstOrFail();
        // Approval is skipped: staff adding it is the approval.
        $this->assertSame(BookingStatus::Confirmed, $booking->status);
        $this->assertSame(InvoiceStatus::Paid, $booking->invoice->status);
        $payment = $booking->invoice->payments()->sole();
        $this->assertSame(Payment::DESK, $payment->gateway);
        $this->assertSame($this->manager->id, $booking->created_by);
        $this->assertGreaterThan(0, $this->customer->notifications()->count());
    }

    public function test_notice_and_booking_ahead_limits_do_not_apply_to_staff(): void
    {
        Sanctum::actingAs($this->manager);

        // Today at 9am is inside the two hours' notice; 1 December is past the 30-day limit.
        $this->postJson('/api/v1/admin/bookings', $this->booking(['date' => '2026-11-02', 'start_time' => '09:00']))->assertCreated();
        $this->postJson('/api/v1/admin/bookings', $this->booking(['date' => '2026-12-01']))->assertCreated();
    }

    public function test_a_past_visit_is_logged_as_completed_without_messaging_the_customer(): void
    {
        Sanctum::actingAs($this->manager);

        $response = $this->postJson('/api/v1/admin/bookings', $this->booking([
            'date' => '2026-10-31',
            'settlement' => 'complimentary',
            'notify_customer' => false,
        ]))->assertCreated()
            ->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.total', 0)
            ->assertJsonPath('data.discount_label', 'Complimentary')
            ->assertJsonPath('data.paid_via', 'free');

        $this->assertNull(Booking::where('reference', $response->json('data.reference'))->value('invoice_id'));
        $this->assertSame(0, $this->customer->notifications()->count());
    }

    public function test_a_past_visit_paid_by_transfer_records_the_payment_quietly(): void
    {
        Sanctum::actingAs($this->manager);

        $response = $this->postJson('/api/v1/admin/bookings', $this->booking([
            'date' => '2026-10-31',
            'settlement' => 'bank_transfer',
            'paid_on' => '2026-10-31',
            'notify_customer' => false,
        ]))->assertCreated()->assertJsonPath('data.status', 'completed')->assertJsonPath('data.paid_via', 'bank_transfer');

        $booking = Booking::where('reference', $response->json('data.reference'))->firstOrFail();
        $this->assertSame('2026-10-31', $booking->invoice->payments()->sole()->transferred_on->toDateString());
        $this->assertSame(0, $this->customer->notifications()->count());

        // Muting lasted only for that booking.
        $this->postJson('/api/v1/admin/bookings', $this->booking())->assertCreated();
        $this->assertGreaterThan(0, $this->customer->notifications()->count());
    }

    public function test_pay_later_holds_the_booking_for_a_day_and_asks_the_customer_to_pay(): void
    {
        Sanctum::actingAs($this->manager);

        $response = $this->postJson('/api/v1/admin/bookings', $this->booking(['settlement' => 'pending']))
            ->assertCreated()
            ->assertJsonPath('data.status', 'held');

        $booking = Booking::where('reference', $response->json('data.reference'))->firstOrFail();
        $this->assertTrue($booking->hold_expires_at->equalTo(now()->addHours(BookingService::APPROVED_HOLD_HOURS)));
        $this->assertSame(InvoiceStatus::Unpaid, $booking->invoice->status);
        $this->assertSame(1, $this->customer->notifications()->count());
    }

    public function test_pay_later_is_refused_for_a_booking_that_has_started(): void
    {
        Sanctum::actingAs($this->manager);

        $this->postJson('/api/v1/admin/bookings', $this->booking(['date' => '2026-10-31', 'settlement' => 'pending']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('settlement');
        $this->assertSame(0, Booking::count());
    }

    public function test_staff_can_add_someone_without_an_account(): void
    {
        Sanctum::actingAs($this->manager);

        $payload = $this->booking(['customer' => ['name' => 'Bola Ade', 'email' => 'Bola@Example.com', 'phone' => '08031234567']]);
        unset($payload['customer_id']);
        $this->postJson('/api/v1/admin/bookings', $payload)
            ->assertCreated()
            ->assertJsonPath('data.customer.email', 'bola@example.com')
            ->assertJsonPath('data.customer.is_guest', true);

        // An email that already has an account means staff should pick that customer instead.
        $payload['customer']['email'] = 'ada@example.com';
        $this->postJson('/api/v1/admin/bookings', $payload)->assertUnprocessable()->assertJsonValidationErrors('customer.email');
    }

    public function test_the_quote_says_when_the_time_has_already_passed(): void
    {
        Sanctum::actingAs($this->manager);

        $this->postJson('/api/v1/admin/bookings/new/quote', $this->booking(['date' => '2026-10-31']))
            ->assertOk()
            ->assertJsonPath('data.total', 1_500_000)
            ->assertJsonPath('data.started', true)
            ->assertJsonPath('data.ended', true);

        $this->getJson('/api/v1/admin/bookings/new/options')
            ->assertOk()
            ->assertJsonPath('data.spaces.0.slug', 'meeting-room')
            ->assertJsonPath('data.today', '2026-11-02');
    }

    public function test_only_staff_who_manage_bookings_can_add_them(): void
    {
        // Front desk can (walk-ins); finance can't.
        Sanctum::actingAs(User::factory()->staff()->create()->assignRole(Role::FrontDesk->value));
        $this->postJson('/api/v1/admin/bookings', $this->booking())->assertCreated();

        Sanctum::actingAs(User::factory()->staff()->create()->assignRole(Role::Finance->value));
        $this->postJson('/api/v1/admin/bookings', $this->booking(['date' => '2026-11-04']))->assertForbidden();

        Sanctum::actingAs($this->customer);
        $this->postJson('/api/v1/admin/bookings', $this->booking())->assertForbidden();
    }
}
