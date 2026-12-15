<?php

namespace App\Notifications;

use App\Enums\EmailTemplateKey;
use App\Models\Booking;
use App\Models\User;
use App\Support\FrontendLinks;
use App\Support\Money;
use App\Workspace\BookingCalendar;
use Illuminate\Notifications\Messages\MailMessage;

/**
 * Booking emails. One class serves every booking template; the template decides the wording.
 */
class BookingNotification extends TemplatedNotification
{
    /**
     * @param  array<string, string>  $extra  e.g. refund_amount, reason, hold_expires
     */
    public function __construct(public EmailTemplateKey $key, public Booking $booking, public array $extra = []) {}

    public function template(): EmailTemplateKey
    {
        return $this->key;
    }

    /**
     * @return array<string, string>
     */
    protected function variables(User $notifiable): array
    {
        return $this->extra + self::bookingVariables($this->booking) + [
            'amount' => Money::format($this->booking->chargedAmount()),
            'check_in_code' => (string) $this->booking->check_in_code,
            'cancellation_policy' => implode(' ', $this->booking->policy_snapshot['summary'] ?? []) ?: 'Contact us to change or cancel.',
            'email' => $notifiable->email,
        ];
    }

    /**
     * Confirmations, reminders and moved bookings carry a calendar invite.
     */
    public function toMail(User $notifiable): MailMessage
    {
        $message = parent::toMail($notifiable);
        if (in_array($this->key, [EmailTemplateKey::BookingConfirmed, EmailTemplateKey::BookingReminder, EmailTemplateKey::BookingRescheduled], true)) {
            $message->attachData(BookingCalendar::ics($this->booking), BookingCalendar::filename($this->booking), ['mime' => 'text/calendar; charset=utf-8; method=PUBLISH']);
        }

        return $message;
    }

    protected function actionUrl(User $notifiable): string
    {
        return match (true) {
            $this->key === EmailTemplateKey::GuestAccountInvite => FrontendLinks::register($notifiable->email),
            // Customers with an account are asked how it went; guests can't sign in to review.
            $this->key === EmailTemplateKey::BookingEnded && ! $notifiable->isGuest() => FrontendLinks::review('booking', (string) $this->booking->reference),
            default => FrontendLinks::booking($this->booking),
        };
    }

    /**
     * Placeholders shared by customer and staff booking emails.
     *
     * @return array<string, string>
     */
    public static function bookingVariables(Booking $booking): array
    {
        $booking->loadMissing('space.location');
        $timezone = $booking->space->location->timezone ?: (string) config('app.display_timezone');
        $startsAt = $booking->starts_at->timezone($timezone);
        $endsAt = $booking->ends_at->timezone($timezone);

        return [
            'booking_reference' => (string) $booking->reference,
            // "Podcast Studio (Premium package)" when booked as a package, so emails say what was booked.
            'space_name' => match (true) {
                (bool) $booking->package_name => "{$booking->space_name} ({$booking->package_name} package)",
                (bool) $booking->game_name => "{$booking->space_name} ({$booking->game_name})",
                default => $booking->space_name,
            },
            'location_name' => $booking->location_name,
            'location_address' => trim($booking->space->location->address.', '.$booking->space->location->city, ', '),
            'booking_date' => $startsAt->isSameDay($endsAt) || $endsAt->format('H:i') === '00:00' && $endsAt->copy()->subMinute()->isSameDay($startsAt)
                ? $startsAt->format('l j F Y')
                : $startsAt->format('j M Y').' to '.$endsAt->format('j M Y'),
            'booking_time' => $startsAt->format('g:ia').' to '.$endsAt->format('g:ia'),
            // "1 person", or "1 person, Desk 4" when the booking has named seats.
            'guests' => $booking->seats.' '.($booking->seats === 1 ? 'person' : 'people').(($seats = $booking->seatLabels()) !== '' ? ", {$seats}" : ''),
        ];
    }
}
