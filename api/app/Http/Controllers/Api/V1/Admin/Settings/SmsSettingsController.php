<?php

namespace App\Http\Controllers\Api\V1\Admin\Settings;

use App\Enums\EmailTemplateKey;
use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\Settings;
use App\Support\Sms;
use App\Support\SmsException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Validation\Rule;

/**
 * BulkSMS Nigeria settings: the API token, the sender ID customers see, and which events send a text.
 */
class SmsSettingsController extends Controller
{
    public function __construct(private Settings $settings, private Sms $sms) {}

    public function show(): JsonResponse
    {
        return response()->json(['data' => $this->current() + ['balance' => $this->balance()]]);
    }

    /**
     * A blank API token keeps the saved one.
     */
    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'api_token' => ['nullable', 'string', 'max:255'],
            'sender_id' => ['required_if:enabled,true', 'nullable', 'string', 'max:11', 'regex:/^[A-Za-z0-9 ]+$/'],
            'events' => ['present', 'array'],
            'events.*' => ['string', Rule::in($this->smsEvents()->map->value->all())],
        ], [
            'sender_id.required_if' => 'Enter the sender ID to turn SMS on.',
            'sender_id.max' => 'Sender IDs can be at most 11 characters.',
            'sender_id.regex' => 'Sender IDs can only use letters, numbers and spaces.',
            'events.*.in' => 'One of the events cannot be sent by SMS.',
        ]);

        if ($validated['enabled'] && ! filled($validated['api_token'] ?? null) && ! filled($this->settings->get('sms.api_token'))) {
            abort(422, 'Enter the API token to turn SMS on.');
        }

        $this->settings->set('sms.enabled', $validated['enabled']);
        $this->settings->set('sms.sender_id', filled($validated['sender_id'] ?? null) ? trim($validated['sender_id']) : null);
        $this->settings->set('sms.events', array_values(array_unique($validated['events'])));
        if (filled($validated['api_token'] ?? null)) {
            $this->settings->set('sms.api_token', trim($validated['api_token']), encrypted: true);
        }

        return response()->json(['data' => $this->current(), 'message' => 'SMS settings saved.']);
    }

    /**
     * Sends a short text to one number, to check the token and sender ID work.
     */
    public function test(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'to' => ['required', 'string', 'max:20', 'regex:/^\+?[0-9\s-]{7,20}$/'],
        ]);
        abort_unless(filled($this->settings->get('sms.api_token')) && filled($this->settings->get('sms.sender_id')), 422, 'Save the API token and sender ID first.');

        try {
            $this->sms->send($validated['to'], config('app.name').': This is a test message. Your SMS settings are working.');
        } catch (SmsException $exception) {
            abort(422, "BulkSMS Nigeria said: {$exception->getMessage()}");
        }

        return response()->json(['message' => "Test SMS sent to {$validated['to']}. It can take a minute to arrive."]);
    }

    /**
     * The wallet balance, read live so it is current after a top-up. A failure is shown, not thrown.
     *
     * @return array{total: float|null, sms_wallet: float|null, low: bool, low_threshold: float, error: string|null}|null
     */
    private function balance(): ?array
    {
        $threshold = (float) config('services.bulksms.low_balance');
        try {
            $balance = $this->sms->balance();
        } catch (SmsException $exception) {
            return ['total' => null, 'sms_wallet' => null, 'low' => false, 'low_threshold' => $threshold, 'error' => $exception->getMessage()];
        } catch (ConnectionException) {
            return ['total' => null, 'sms_wallet' => null, 'low' => false, 'low_threshold' => $threshold, 'error' => "Couldn't reach BulkSMS Nigeria."];
        }

        return $balance === null ? null : $balance + ['low' => $balance['total'] < $threshold, 'low_threshold' => $threshold, 'error' => null];
    }

    /**
     * @return Collection<int, EmailTemplateKey>
     */
    private function smsEvents(): Collection
    {
        return collect(EmailTemplateKey::cases())
            ->filter(fn (EmailTemplateKey $key) => $key->smsText() !== null && $key !== EmailTemplateKey::CustomerMessage)
            ->values();
    }

    /**
     * @return array<string, mixed>
     */
    private function current(): array
    {
        $enabled = $this->sms->enabledEvents();

        return [
            'enabled' => (bool) $this->settings->get('sms.enabled', false),
            'api_token_set' => filled($this->settings->get('sms.api_token')),
            'sender_id' => $this->settings->get('sms.sender_id', config('app.name')),
            'configured' => $this->sms->isConfigured(),
            'customers_with_phone' => User::query()->where('type', User::TYPE_CUSTOMER)->whereNotNull('phone')->where('phone', '!=', '')->count(),
            'events' => $this->smsEvents()->map(fn (EmailTemplateKey $key) => [
                'key' => $key->value,
                'name' => $key->name(),
                'group' => $key->group(),
                'description' => $key->description(),
                'enabled' => in_array($key->value, $enabled, true),
                'text' => $key->smsText(),
            ])->all(),
        ];
    }
}
