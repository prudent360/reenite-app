<?php

namespace Tests\Feature\Workspace;

use App\Enums\Role;
use App\Models\Booking;
use App\Models\Space;
use App\Models\User;
use App\Models\WaitlistEntry;
use App\Notifications\WaitlistNotification;
use App\Workspace\BookingService;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class WaitlistTest extends TestCase
{
    use RefreshDatabase;

    private Space $space;

    private Booking $booking;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        $this->space = Space::factory()->create(['slug' => 'meeting-room']);
        // Tomorrow 10:00 to 12:00 (factory default), in the location's time zone.
        $this->booking = Booking::factory()->for($this->space)->create();
    }

    private function join(User $customer, string $start = '10:00', string $end = '11:00')
    {
        $timezone = $this->space->location->timezone ?: config('app.display_timezone');

        return $this->actingAs($customer)->postJson('/api/v1/waitlist', [
            'space' => 'meeting-room',
            'date' => $this->booking->starts_at->timezone($timezone)->toDateString(),
            'start_time' => $start,
            'end_time' => $end,
        ]);
    }

    public function test_customers_join_only_for_times_that_are_taken(): void
    {
        $timezone = $this->space->location->timezone ?: config('app.display_timezone');
        $this->booking->update([
            'starts_at' => now()->addDay()->timezone($timezone)->setTime(10, 0)->utc(),
            'ends_at' => now()->addDay()->timezone($timezone)->setTime(12, 0)->utc(),
        ]);
        $customer = User::factory()->create();

        $this->join($customer)->assertCreated()->assertJsonPath('data.status', 'waiting');
        $this->join($customer)->assertUnprocessable()->assertJsonPath('message', "You're already on the waitlist for that time.");
        $this->join($customer, '14:00', '15:00')->assertUnprocessable();

        $this->actingAs($customer)->getJson('/api/v1/waitlist')->assertJsonCount(1, 'data');
    }

    public function test_cancelling_the_booking_tells_everyone_waiting_who_now_fits(): void
    {
        Notification::fake();
        $timezone = $this->space->location->timezone ?: config('app.display_timezone');
        $this->booking->update([
            'starts_at' => now()->addDay()->timezone($timezone)->setTime(10, 0)->utc(),
            'ends_at' => now()->addDay()->timezone($timezone)->setTime(12, 0)->utc(),
        ]);
        $first = User::factory()->create();
        $second = User::factory()->create();
        $leaver = User::factory()->create();
        $this->join($first)->assertCreated();
        $this->join($second, '11:00', '12:00')->assertCreated();
        $leaving = $this->join($leaver)->json('data.id');
        $this->actingAs($leaver)->deleteJson("/api/v1/waitlist/{$leaving}")->assertNoContent();

        $staff = User::factory()->staff()->create()->assignRole(Role::SuperAdmin->value);
        app(BookingService::class)->cancel($this->booking->refresh(), $staff, 'Customer asked', 100);

        Notification::assertSentTo([$first, $second], WaitlistNotification::class);
        Notification::assertNotSentTo($leaver, WaitlistNotification::class);
        $this->assertSame(2, WaitlistEntry::where('status', WaitlistEntry::NOTIFIED)->count());
    }

    public function test_an_expired_hold_frees_the_time_too(): void
    {
        Notification::fake();
        $timezone = $this->space->location->timezone ?: config('app.display_timezone');
        $this->booking->delete();
        $held = Booking::factory()->for($this->space)->held()->create([
            'starts_at' => now()->addDay()->timezone($timezone)->setTime(10, 0)->utc(),
            'ends_at' => now()->addDay()->timezone($timezone)->setTime(12, 0)->utc(),
        ]);
        $this->booking = $held;
        $waiting = User::factory()->create();
        $this->join($waiting)->assertCreated();

        $held->update(['hold_expires_at' => now()->subMinute()]);
        app(BookingService::class)->expireHolds();

        Notification::assertSentTo($waiting, WaitlistNotification::class);
    }
}
