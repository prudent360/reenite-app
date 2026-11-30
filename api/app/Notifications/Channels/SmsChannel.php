<?php

namespace App\Notifications\Channels;

use App\Models\User;
use App\Notifications\TemplatedNotification;
use App\Support\Sms;
use Illuminate\Support\Facades\Log;

/**
 * Delivers a templated notification by SMS as well as by email. An SMS failure is logged and
 * never stops the email or the work that sent it.
 */
class SmsChannel
{
    public function __construct(private Sms $sms) {}

    public function send(User $notifiable, TemplatedNotification $notification): void
    {
        if (! $this->sms->shouldSend($notification->template(), $notifiable)) {
            return;
        }

        try {
            $this->sms->send((string) $notifiable->phone, $notification->toSms($notifiable));
        } catch (\Throwable $exception) {
            Log::warning('SMS not sent', [
                'event' => $notification->template()->value,
                'user' => $notifiable->id,
                'error' => $exception->getMessage(),
            ]);
        }
    }
}
