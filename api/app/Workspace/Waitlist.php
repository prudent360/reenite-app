<?php

namespace App\Workspace;

use App\Models\Booking;
use App\Models\Space;
use App\Models\WaitlistEntry;
use App\Notifications\WaitlistNotification;
use Carbon\CarbonImmutable;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;

/**
 * Tells people waiting for a space when time frees up there. Everyone who now fits is told at
 * once and the first to book gets it; anyone told who misses out can be told again later.
 */
class Waitlist
{
    /** Someone told about a spot isn't told again for this long, so a flurry of changes doesn't spam them. */
    public const RENOTIFY_MINUTES = 30;

    public function __construct(private Availability $availability) {}

    /**
     * A booking stopped holding its time (cancelled, declined, hold expired, or ended early).
     * Never throws: the cancellation that called it has already happened.
     */
    public function bookingReleased(Booking $booking, ?Carbon $from = null): int
    {
        try {
            return $this->timeFreed($booking->space()->with(['location', 'type'])->firstOrFail(), $from ?? $booking->starts_at, $booking->ends_at);
        } catch (\Throwable $exception) {
            report($exception);
            Log::warning('Waitlist not checked', ['booking' => $booking->reference, 'error' => $exception->getMessage()]);

            return 0;
        }
    }

    public function timeFreed(Space $space, Carbon $from, Carbon $to): int
    {
        $entries = WaitlistEntry::query()
            ->active()
            ->where('space_id', $space->id)
            ->where('starts_at', '<', $to)
            ->where('ends_at', '>', $from)
            ->where(fn ($query) => $query->whereNull('notified_at')->orWhere('notified_at', '<', now()->subMinutes(self::RENOTIFY_MINUTES)))
            ->with('user')
            ->orderBy('created_at')
            ->get();

        $told = 0;
        foreach ($entries as $entry) {
            $fits = $this->availability->hasRoom($space, CarbonImmutable::parse($entry->starts_at), CarbonImmutable::parse($entry->ends_at), $entry->seats, null, $entry->user_id);
            if (! $fits || ! $entry->user?->isActive()) {
                continue;
            }

            $entry->update(['status' => WaitlistEntry::NOTIFIED, 'notified_at' => now()]);
            $entry->user->notify(new WaitlistNotification($entry->setRelation('space', $space)));
            $told++;
        }

        return $told;
    }
}
