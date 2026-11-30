<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * Proves a user owns the phone number on their account: a six-digit code by SMS, typed back in.
 * Only a hash of the code is kept, for ten minutes, tied to the number it was sent to.
 */
class PhoneVerification
{
    public const EXPIRES_MINUTES = 10;

    public const MAX_ATTEMPTS = 5;

    /** Seconds before another code can be sent to the same person. */
    public const RESEND_SECONDS = 60;

    public function __construct(private Sms $sms) {}

    /**
     * Texts a new code to the user's phone. Returns when they can ask for another.
     *
     * @throws ValidationException
     */
    public function send(User $user): int
    {
        if (! filled($user->phone) || Sms::normalisePhone((string) $user->phone) === null) {
            throw ValidationException::withMessages(['phone' => 'Add a valid phone number to your profile first.']);
        }
        if ($user->phone_verified_at !== null) {
            throw ValidationException::withMessages(['phone' => 'This number is already verified.']);
        }
        if (! $this->sms->isConfigured()) {
            throw ValidationException::withMessages(['phone' => "We can't send text messages right now. Please try again later."]);
        }

        $pending = Cache::get($this->key($user));
        if (is_array($pending) && $pending['phone'] === $user->phone && now()->timestamp - $pending['sent_at'] < self::RESEND_SECONDS) {
            $wait = self::RESEND_SECONDS - (now()->timestamp - $pending['sent_at']);
            throw ValidationException::withMessages(['phone' => "Please wait {$wait} seconds before asking for another code."]);
        }

        $code = (string) random_int(100000, 999999);

        try {
            $this->sms->send((string) $user->phone, config('app.name').": Your verification code is {$code}. It expires in ".self::EXPIRES_MINUTES.' minutes. Do not share it with anyone.', otp: true);
        } catch (SmsException $exception) {
            report($exception);
            throw ValidationException::withMessages(['phone' => "We couldn't send a text to that number. Check it and try again."]);
        }

        Cache::put($this->key($user), [
            'hash' => Hash::make($code),
            'phone' => $user->phone,
            'attempts' => 0,
            'sent_at' => now()->timestamp,
        ], now()->addMinutes(self::EXPIRES_MINUTES));

        return self::RESEND_SECONDS;
    }

    /**
     * Checks a code and marks the phone verified.
     *
     * @throws ValidationException
     */
    public function verify(User $user, string $code): void
    {
        $pending = Cache::get($this->key($user));
        if (! is_array($pending) || $pending['phone'] !== $user->phone) {
            throw ValidationException::withMessages(['code' => 'That code has expired. Send a new one.']);
        }

        if (! Hash::check(trim($code), $pending['hash'])) {
            $pending['attempts']++;
            if ($pending['attempts'] >= self::MAX_ATTEMPTS) {
                Cache::forget($this->key($user));
                throw ValidationException::withMessages(['code' => 'Too many wrong codes. Send a new one.']);
            }
            Cache::put($this->key($user), $pending, now()->addMinutes(self::EXPIRES_MINUTES));
            throw ValidationException::withMessages(['code' => "That code isn't right. Check the text and try again."]);
        }

        Cache::forget($this->key($user));
        $user->forceFill(['phone_verified_at' => now()])->save();
    }

    private function key(User $user): string
    {
        return "phone-verification:{$user->id}";
    }
}
