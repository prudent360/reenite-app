<?php

namespace Tests\Feature\Workspace;

use App\Enums\BookingStatus;
use App\Enums\EmailTemplateKey;
use App\Enums\Role;
use App\Models\Booking;
use App\Models\Location;
use App\Models\Space;
use App\Models\SpaceType;
use App\Models\User;
use App\Notifications\BookingNotification;
use App\Notifications\CustomerMessageNotification;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BookingBulkTest extends TestCase
{
    use RefreshDatabase;

    private Space $room;

    private User $frontDesk;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        // Monday 2 November 2026, 8:00am in Uyo.
        $this->travelTo('2026-11-02 07:00:00');
        Notification::fake();

        $this->room = Space::factory()->for(Location::factory()->create(['name' => 'Reenite Uyo']))->for(SpaceType::factory()->create(['booking_mode' => SpaceType::EXCLUSIVE]), 'type')->create([
            'name' => 'Meeting Room', 'slug' => 'meeting-room', 'capacity' => 10, 'min_duration_minutes' => 60, 'buffer_minutes' => 0, 'min_notice_minutes' => 120, 'advance_booking_days' => 90,
        ]);
        $this->room->rates()->create(['unit' => 'hour', 'price' => 750_000, 'is_active' => true]);
        $this->frontDesk = User::factory()->staff()->create()->assignRole(Role::FrontDesk->value);
    }

    public function test_staff_message_everyone_behind_the_selected_bookings_once_each(): void
    {
        $ada = User::factory()->create(['name' => 'Ada Obi']);
        $bayo = User::factory()->create(['name' => 'Bayo Ade', 'status' => User::STATUS_SUSPENDED]);
        $first = Booking::factory()->for($this->room)->for($ada)->create(['starts_at' => '2026-11-01 09:00:00', 'ends_at' => '2026-11-01 11:00:00']);
        $second = Booking::factory()->for($this->room)->for($ada)->create(['starts_at' => '2026-10-30 09:00:00', 'ends_at' => '2026-10-30 11:00:00']);
        $third = Booking::factory()->for($this->room)->for($bayo)->create(['starts_at' => '2026-10-29 09:00:00', 'ends_at' => '2026-10-29 11:00:00']);
        $payload = ['ids' => [$first->id, $second->id, $third->id], 'subject' => 'Thank you for visiting', 'message' => 'Thanks for using our space.', 'channels' => ['email']];

        Sanctum::actingAs($ada);
        $this->postJson('/api/v1/admin/bookings/bulk/message', $payload)->assertForbidden();

        Sanctum::actingAs($this->frontDesk);
        $this->postJson('/api/v1/admin/bookings/bulk/message', $payload)
            ->assertOk()
            ->assertJsonPath('recipients', 1)
            ->assertJsonPath('message', 'Sending email to 1. It can take a minute or two to arrive.');

        Notification::assertSentToTimes($ada, CustomerMessageNotification::class, 1);
        Notification::assertNotSentTo($bayo, CustomerMessageNotification::class);
    }

    public function test_a_bulk_action_applies_where_it_can_and_explains_the_rest(): void
    {
        $started = Booking::factory()->for($this->room)->create(['starts_at' => '2026-11-02 06:30:00', 'ends_at' => '2026-11-02 08:30:00']);
        $later = Booking::factory()->for($this->room)->create(['starts_at' => '2026-11-04 09:00:00', 'ends_at' => '2026-11-04 11:00:00']);

        Sanctum::actingAs($this->frontDesk);
        $this->postJson('/api/v1/admin/bookings/bulk/action', ['ids' => [$started->id, $later->id], 'action' => 'no_show'])
            ->assertOk()
            ->assertJsonPath('done', 1)
            ->assertJsonPath('skipped.0.reference', $later->reference)
            ->assertJsonPath('message', "1 booking marked as a no-show. 1 was skipped: {$later->reference}: This booking hasn't started yet. Cancel it instead.");

        $this->assertSame(BookingStatus::NoShow, $started->fresh()->status);
        $this->assertSame(BookingStatus::Confirmed, $later->fresh()->status);
    }

    public function test_cancelling_in_bulk_needs_a_reason_and_refund_choice(): void
    {
        $booking = Booking::factory()->for($this->room)->create(['starts_at' => '2026-11-04 09:00:00', 'ends_at' => '2026-11-04 11:00:00']);

        Sanctum::actingAs($this->frontDesk);
        $this->postJson('/api/v1/admin/bookings/bulk/action', ['ids' => [$booking->id], 'action' => 'cancel'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['reason', 'refund_percent']);

        $this->postJson('/api/v1/admin/bookings/bulk/action', ['ids' => [$booking->id], 'action' => 'cancel', 'reason' => 'Room closed for repairs.', 'refund_percent' => 100])
            ->assertOk()
            ->assertJsonPath('message', '1 booking cancelled.');

        $this->assertSame(BookingStatus::Cancelled, $booking->fresh()->status);
        Notification::assertSentTo($booking->user, BookingNotification::class, fn (BookingNotification $notification) => $notification->key === EmailTemplateKey::BookingCancelled);
    }

    public function test_staff_move_a_booking_to_a_free_time_and_the_customer_is_told(): void
    {
        $booking = Booking::factory()->for($this->room)->create(['starts_at' => '2026-11-03 09:00:00', 'ends_at' => '2026-11-03 11:00:00', 'reminder_sent_at' => now()]);
        Booking::factory()->for($this->room)->create(['starts_at' => '2026-11-04 09:00:00', 'ends_at' => '2026-11-04 11:00:00']);

        Sanctum::actingAs($this->frontDesk);
        // Uyo is UTC+1, so 10:00 local is 09:00 UTC: the other booking's slot.
        $this->putJson("/api/v1/admin/bookings/{$booking->reference}/reschedule", ['date' => '2026-11-04', 'start_time' => '10:00'])->assertUnprocessable();
        $this->putJson("/api/v1/admin/bookings/{$booking->reference}/reschedule", ['date' => '2026-11-03', 'start_time' => '10:00'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['date' => 'That is the time it is already booked for.']);

        $this->putJson("/api/v1/admin/bookings/{$booking->reference}/reschedule", ['date' => '2026-11-04', 'start_time' => '14:00'])
            ->assertOk()
            ->assertJsonPath('data.starts_at', '2026-11-04T13:00:00+00:00')
            ->assertJsonPath('data.ends_at', '2026-11-04T15:00:00+00:00');

        $this->assertNull($booking->fresh()->reminder_sent_at);
        $this->assertSame($booking->total, $booking->fresh()->total);
        Notification::assertSentTo($booking->user, BookingNotification::class, fn (BookingNotification $notification) => $notification->key === EmailTemplateKey::BookingRescheduled
            && str_contains($notification->extra['previous_time'], '10:00'));
    }

    public function test_closed_bookings_cannot_be_moved(): void
    {
        $booking = Booking::factory()->for($this->room)->create(['starts_at' => '2026-11-01 09:00:00', 'ends_at' => '2026-11-01 11:00:00', 'status' => BookingStatus::Completed]);

        Sanctum::actingAs($this->frontDesk);
        $this->putJson("/api/v1/admin/bookings/{$booking->reference}/reschedule", ['date' => '2026-11-04', 'start_time' => '14:00'])
            ->assertUnprocessable()
            ->assertJsonPath('message', 'Only bookings that are awaiting payment, awaiting approval or confirmed can be moved. This one is completed.');
        Notification::assertNothingSent();
    }
}
