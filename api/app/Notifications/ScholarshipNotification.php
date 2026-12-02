<?php

namespace App\Notifications;

use App\Enums\EmailTemplateKey;
use App\Models\ScholarshipApplication;
use App\Models\User;
use App\Support\FrontendLinks;

/**
 * Scholarship application emails: received, status changes and the deadline reminder.
 */
class ScholarshipNotification extends TemplatedNotification
{
    /**
     * @param  array<string, string>  $extra  e.g. status, message
     */
    public function __construct(public EmailTemplateKey $key, public ScholarshipApplication $application, public array $extra = []) {}

    public function template(): EmailTemplateKey
    {
        return $this->key;
    }

    /**
     * @return array<string, string>
     */
    protected function variables(User $notifiable): array
    {
        $programme = $this->application->programme;

        return $this->extra + [
            'programme_title' => $programme->title,
            'application_reference' => (string) ($this->application->reference ?? 'your draft'),
            'deadline' => $programme->closes_at?->timezone((string) config('app.display_timezone'))->format('j M Y, g:ia') ?? 'soon',
        ];
    }

    protected function actionUrl(User $notifiable): string
    {
        return FrontendLinks::scholarshipApplication($this->application->programme->slug);
    }
}
