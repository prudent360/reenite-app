<?php

namespace App\Notifications;

use App\Enums\EmailTemplateKey;
use App\Models\User;
use App\Models\WaitlistEntry;
use App\Support\FrontendLinks;

/**
 * "A spot opened up" for someone on the waitlist, with a link straight to booking that day.
 */
class WaitlistNotification extends TemplatedNotification
{
    public function __construct(public WaitlistEntry $entry) {}

    public function template(): EmailTemplateKey
    {
        return EmailTemplateKey::WaitlistSpotOpen;
    }

    /**
     * @return array<string, string>
     */
    protected function variables(User $notifiable): array
    {
        $space = $this->entry->space;
        $timezone = $space->location->timezone ?: (string) config('app.display_timezone');
        $startsAt = $this->entry->starts_at->timezone($timezone);
        $endsAt = $this->entry->ends_at->timezone($timezone);

        return [
            'booking_reference' => '',
            'space_name' => $space->name,
            'location_name' => $space->location->name,
            'location_address' => trim($space->location->address.', '.$space->location->city, ', '),
            'booking_date' => $startsAt->isSameDay($endsAt) ? $startsAt->format('l j F Y') : $startsAt->format('j M Y').' to '.$endsAt->format('j M Y'),
            'booking_time' => $startsAt->format('g:ia').' to '.$endsAt->format('g:ia'),
            'guests' => $this->entry->seats.' '.($this->entry->seats === 1 ? 'person' : 'people'),
        ];
    }

    protected function actionUrl(User $notifiable): string
    {
        $timezone = $this->entry->space->location->timezone ?: (string) config('app.display_timezone');

        return FrontendLinks::bookSpace($this->entry->space->slug, $this->entry->starts_at->timezone($timezone)->toDateString());
    }
}
