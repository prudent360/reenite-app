<?php

namespace App\Notifications;

use App\Enums\EmailTemplateKey;
use App\Models\User;
use App\Models\Visitor;
use App\Support\FrontendLinks;

/**
 * Tells a member the front desk has signed in the guest they were expecting.
 */
class VisitorArrivedNotification extends TemplatedNotification
{
    public function __construct(public Visitor $visitor) {}

    public function template(): EmailTemplateKey
    {
        return EmailTemplateKey::VisitorArrived;
    }

    /**
     * @return array<string, string>
     */
    protected function variables(User $notifiable): array
    {
        return [
            'visitor_name' => $this->visitor->name,
            'location_name' => (string) ($this->visitor->location?->name ?? config('app.name')),
            'arrived_at' => (string) $this->visitor->arrived_at?->timezone((string) config('app.display_timezone'))->format('g:ia'),
            'purpose' => (string) $this->visitor->purpose,
        ];
    }

    protected function actionUrl(User $notifiable): string
    {
        return FrontendLinks::visitors();
    }
}
