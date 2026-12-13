<?php

namespace App\Workspace;

use App\Models\Booking;
use App\Support\FrontendLinks;

/**
 * A booking as a calendar invite (.ics), attached to confirmation and reminder emails so
 * Gmail, Apple Mail and Outlook offer "Add to calendar".
 */
class BookingCalendar
{
    public static function filename(Booking $booking): string
    {
        return "booking-{$booking->reference}.ics";
    }

    public static function ics(Booking $booking): string
    {
        $booking->loadMissing('space.location');
        $location = $booking->space?->location;
        $title = match (true) {
            (bool) $booking->package_name => "{$booking->space_name} ({$booking->package_name} package)",
            (bool) $booking->game_name => "{$booking->space_name} ({$booking->game_name})",
            default => $booking->space_name,
        }.' at '.config('app.name');
        $address = $location ? trim("{$booking->location_name}, {$location->address}, {$location->city}", ', ') : (string) $booking->location_name;
        $details = implode("\n", array_filter([
            "Booking {$booking->reference}",
            $booking->check_in_code ? "Check-in code: {$booking->check_in_code}" : null,
            'Manage your booking: '.FrontendLinks::booking($booking),
        ]));
        $utc = fn ($time) => $time->copy()->utc()->format('Ymd\THis\Z');

        $lines = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//'.config('app.name').'//Bookings//EN',
            'CALSCALE:GREGORIAN',
            'METHOD:PUBLISH',
            'BEGIN:VEVENT',
            // Stable per booking, so a second invite (the reminder) updates the same event.
            'UID:'.$booking->reference.'@'.(parse_url(FrontendLinks::base(), PHP_URL_HOST) ?: 'reenite'),
            'DTSTAMP:'.$utc(now()),
            'DTSTART:'.$utc($booking->starts_at),
            'DTEND:'.$utc($booking->ends_at),
            'SUMMARY:'.self::escape($title),
            'LOCATION:'.self::escape($address),
            'DESCRIPTION:'.self::escape($details),
            'URL:'.FrontendLinks::booking($booking),
            'STATUS:CONFIRMED',
            'BEGIN:VALARM',
            'TRIGGER:-PT1H',
            'ACTION:DISPLAY',
            'DESCRIPTION:'.self::escape($title),
            'END:VALARM',
            'END:VEVENT',
            'END:VCALENDAR',
        ];

        return implode("\r\n", array_map(self::fold(...), $lines))."\r\n";
    }

    private static function escape(string $text): string
    {
        return str_replace(['\\', ';', ',', "\r\n", "\n"], ['\\\\', '\;', '\,', '\n', '\n'], $text);
    }

    /**
     * Lines longer than 75 bytes continue on the next line after a space, as the format requires.
     */
    private static function fold(string $line): string
    {
        if (strlen($line) <= 75) {
            return $line;
        }
        $parts = [];
        while (strlen($line) > 75) {
            $cut = 75;
            // Don't split a multi-byte character (e.g. ₦).
            while ($cut > 0 && (ord($line[$cut]) & 0xC0) === 0x80) {
                $cut--;
            }
            $parts[] = substr($line, 0, $cut);
            $line = substr($line, $cut);
        }
        $parts[] = $line;

        return implode("\r\n ", $parts);
    }
}
