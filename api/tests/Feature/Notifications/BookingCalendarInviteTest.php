<?php

namespace Tests\Feature\Notifications;

use App\Enums\EmailTemplateKey;
use App\Models\Booking;
use App\Models\User;
use App\Notifications\BookingNotification;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class BookingCalendarInviteTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(SettingsSeeder::class);
    }

    public function test_confirmation_and_reminder_emails_carry_a_calendar_invite(): void
    {
        $customer = User::factory()->create();
        $booking = Booking::factory()->for($customer)->create([
            'starts_at' => '2026-11-03 09:00:00', 'ends_at' => '2026-11-03 11:00:00', 'check_in_code' => 'K7Q2MX',
            'space_name' => 'Meeting Room', 'location_name' => 'Reenite Uyo',
        ]);

        foreach ([EmailTemplateKey::BookingConfirmed, EmailTemplateKey::BookingReminder] as $key) {
            $attachments = (new BookingNotification($key, $booking))->toMail($customer)->rawAttachments;

            $this->assertCount(1, $attachments);
            $this->assertSame("booking-{$booking->reference}.ics", $attachments[0]['name']);
            $ics = $attachments[0]['data'];
            $this->assertStringContainsString("DTSTART:20261103T090000Z\r\n", $ics);
            $this->assertStringContainsString("DTEND:20261103T110000Z\r\n", $ics);
            $this->assertStringContainsString('SUMMARY:Meeting Room at '.config('app.name'), $ics);
            $this->assertStringContainsString('Check-in code: K7Q2MX', $ics);
            $this->assertStringContainsString("UID:{$booking->reference}@", $ics);
        }

        $this->assertSame([], (new BookingNotification(EmailTemplateKey::BookingCancelled, $booking))->toMail($customer)->rawAttachments);
    }
}
