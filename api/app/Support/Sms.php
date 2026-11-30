<?php

namespace App\Support;

use App\Enums\EmailTemplateKey;
use App\Models\EmailTemplate;
use App\Models\User;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

/**
 * Text messages through BulkSMS Nigeria (bulksmsnigeria.com, API v2).
 *
 * Unlike WhatsApp, SMS needs no approved templates: the wording for each event comes from
 * EmailTemplateKey::smsText(), and admins choose which events send it.
 */
class Sms
{
    public function __construct(private Settings $settings) {}

    public function isConfigured(): bool
    {
        return (bool) $this->settings->get('sms.enabled', false)
            && filled($this->settings->get('sms.api_token'))
            && filled($this->settings->get('sms.sender_id'));
    }

    /**
     * Events admins have switched on for SMS.
     *
     * @return list<string>
     */
    public function enabledEvents(): array
    {
        $saved = $this->settings->get('sms.events');

        return is_array($saved) ? array_values($saved) : array_map(fn (EmailTemplateKey $key) => $key->value, EmailTemplateKey::defaultSmsEvents());
    }

    public function isEnabledFor(EmailTemplateKey $key): bool
    {
        return $key->smsText() !== null && in_array($key->value, $this->enabledEvents(), true);
    }

    public function shouldSend(EmailTemplateKey $key, object $notifiable): bool
    {
        return $notifiable instanceof User
            && self::normalisePhone((string) $notifiable->phone) !== null
            && $this->isConfigured()
            && $this->isEnabledFor($key);
    }

    /**
     * The event's text with its placeholders filled in.
     *
     * @param  array<string, string>  $variables
     */
    public static function render(EmailTemplateKey $key, array $variables): string
    {
        return self::clean((string) EmailTemplate::interpolate($key->smsText(), $variables));
    }

    /**
     * Sends one message and returns BulkSMS Nigeria's message ID.
     *
     * @throws SmsException when the number is invalid or BulkSMS Nigeria refuses the message
     */
    public function send(string $phone, string $message): string
    {
        $to = self::normalisePhone($phone);
        if ($to === null) {
            throw new SmsException('That phone number is not valid for SMS.');
        }

        $response = Http::withToken((string) $this->settings->get('sms.api_token'))
            ->acceptJson()
            ->asJson()
            ->timeout(15)
            ->post(rtrim((string) config('services.bulksms.url'), '/').'/sms', [
                'from' => (string) $this->settings->get('sms.sender_id'),
                'to' => $to,
                'body' => self::clean($message),
                'gateway' => (string) config('services.bulksms.gateway'),
            ]);

        if ($response->failed() || $response->json('status') !== 'success') {
            throw new SmsException((string) ($response->json('error.message') ?? $response->json('message') ?? "BulkSMS Nigeria refused the message (HTTP {$response->status()})."));
        }

        return (string) $response->json('data.message_id');
    }

    /**
     * Nigerian numbers are stored as typed (0803..., +234 803...). BulkSMS Nigeria wants 2348031234567.
     */
    public static function normalisePhone(string $phone): ?string
    {
        return WhatsApp::normalisePhone($phone);
    }

    /**
     * One line of plain text. The naira sign and curly quotes are not in the standard SMS
     * alphabet, so they are swapped for plain characters that every phone shows.
     */
    public static function clean(string $message): string
    {
        $message = strtr($message, ['₦' => 'NGN ', '‘' => "'", '’' => "'", '“' => '"', '”' => '"', '–' => '-', '—' => '-', '…' => '...']);

        return Str::limit(trim((string) preg_replace('/\s+/', ' ', $message)), 1530, '...');
    }
}
