<?php

namespace App\Support;

use App\Enums\EmailTemplateKey;
use App\Models\User;
use App\Notifications\CustomerMessageNotification;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\Rule;

/**
 * Sends a message staff wrote to customers they picked, from the Customers or Bookings page, by
 * any mix of email, WhatsApp and SMS. Suspended customers are skipped.
 */
class CustomerMessenger
{
    public function __construct(private WhatsApp $whatsApp, private Sms $sms) {}

    /**
     * @return array<string, list<mixed>>
     */
    public static function rules(): array
    {
        return [
            'subject' => ['required', 'string', 'max:150'],
            'message' => ['required', 'string', 'max:2000'],
            'channels' => ['required', 'array', 'min:1'],
            'channels.*' => ['string', Rule::in([CustomerMessageNotification::EMAIL, CustomerMessageNotification::WHATSAPP, CustomerMessageNotification::SMS])],
        ];
    }

    /**
     * @param  Collection<int, User>  $customers
     * @param  list<string>  $channels
     * @return array{recipients: int, whatsapp: int, sms: int, message: string}
     */
    public function send(Collection $customers, string $subject, string $message, array $channels): array
    {
        $customers = $customers->where('status', User::STATUS_ACTIVE)->values();
        $channels = array_values(array_unique($channels));

        $byWhatsApp = 0;
        if (in_array(CustomerMessageNotification::WHATSAPP, $channels, true)) {
            if (! $this->whatsApp->isConfigured() || ! $this->whatsApp->templateFor(EmailTemplateKey::CustomerMessage)) {
                abort_if($channels === [CustomerMessageNotification::WHATSAPP], 422, 'WhatsApp isn\'t ready for messages yet. In Settings, WhatsApp, add your approved template for "Message from the team".');
            } else {
                $byWhatsApp = $customers->filter(fn (User $customer) => $customer->wantsWhatsApp())->count();
            }
        }

        $bySms = 0;
        if (in_array(CustomerMessageNotification::SMS, $channels, true)) {
            if (! $this->sms->isConfigured()) {
                abort_if($channels === [CustomerMessageNotification::SMS], 422, "SMS isn't set up yet. Add your BulkSMS Nigeria details in Settings, SMS.");
            } else {
                $bySms = $customers->filter(fn (User $customer) => Sms::normalisePhone((string) $customer->phone) !== null)->count();
            }
        }

        Notification::send($customers, new CustomerMessageNotification($subject, $message, $channels));

        $count = $customers->count();
        $parts = [];
        if (in_array(CustomerMessageNotification::EMAIL, $channels, true)) {
            $parts[] = "email to {$count}";
        }
        if (in_array(CustomerMessageNotification::WHATSAPP, $channels, true)) {
            $parts[] = "WhatsApp to {$byWhatsApp} who opted in";
        }
        if (in_array(CustomerMessageNotification::SMS, $channels, true)) {
            $parts[] = "SMS to {$bySms} with a phone number";
        }

        return [
            'recipients' => $count,
            'whatsapp' => $byWhatsApp,
            'sms' => $bySms,
            'message' => $count === 0 ? 'No active customers selected, so nothing was sent.' : 'Sending '.implode(' and ', $parts).'. It can take a minute or two to arrive.',
        ];
    }
}
