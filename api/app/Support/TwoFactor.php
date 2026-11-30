<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use PragmaRX\Google2FA\Google2FA;

/**
 * Two-step sign-in with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy...).
 *
 * After the password, the person types the 6-digit code from their app, or one of their single-use
 * recovery codes if they've lost their phone. Admins can make it compulsory for every staff account.
 */
class TwoFactor
{
    /** How long someone has to type the code after their password is accepted. */
    public const CHALLENGE_MINUTES = 10;

    public const RECOVERY_CODES = 8;

    public function __construct(private Google2FA $google2fa, private Settings $settings) {}

    public function isRequiredFor(User $user): bool
    {
        return $user->isStaff() && (bool) $this->settings->get('security.require_staff_two_factor', false);
    }

    /**
     * Starts setup with a new secret. It isn't switched on until a first code is confirmed.
     *
     * @return array{secret: string, otpauth_url: string}
     */
    public function start(User $user): array
    {
        $secret = $this->google2fa->generateSecretKey(32);
        $user->forceFill(['two_factor_secret' => $secret, 'two_factor_confirmed_at' => null, 'two_factor_recovery_codes' => null])->save();

        return [
            'secret' => $secret,
            'otpauth_url' => $this->google2fa->getQRCodeUrl((string) config('app.name'), $user->email, $secret),
        ];
    }

    /**
     * Switches two-step sign-in on once the app shows the right code. Returns the recovery codes,
     * which are only ever shown this once.
     *
     * @return list<string>
     *
     * @throws ValidationException
     */
    public function confirm(User $user, string $code): array
    {
        if (! filled($user->two_factor_secret)) {
            throw ValidationException::withMessages(['code' => 'Start the setup again.']);
        }
        if (! $this->verifyCode($user, $code)) {
            throw ValidationException::withMessages(['code' => "That code isn't right. Check the time on your phone is set automatically, then try the newest code."]);
        }

        $user->forceFill(['two_factor_confirmed_at' => now()])->save();

        return $this->regenerateRecoveryCodes($user);
    }

    /**
     * @return list<string>
     */
    public function regenerateRecoveryCodes(User $user): array
    {
        $codes = array_map(fn () => Str::lower(Str::random(5).'-'.Str::random(5)), range(1, self::RECOVERY_CODES));
        $user->forceFill(['two_factor_recovery_codes' => $codes])->save();

        return $codes;
    }

    public function disable(User $user): void
    {
        $user->forceFill(['two_factor_secret' => null, 'two_factor_recovery_codes' => null, 'two_factor_confirmed_at' => null])->save();
    }

    /**
     * Accepts an authenticator code (never the same one twice) or a recovery code (used up once accepted).
     */
    public function passes(User $user, ?string $code, ?string $recoveryCode): bool
    {
        if (filled($code)) {
            return $this->verifyCode($user, (string) $code);
        }
        if (filled($recoveryCode)) {
            $codes = $user->two_factor_recovery_codes ?? [];
            $match = array_search(Str::lower(trim((string) $recoveryCode)), $codes, true);
            if ($match === false) {
                return false;
            }
            unset($codes[$match]);
            $user->forceFill(['two_factor_recovery_codes' => array_values($codes)])->save();

            return true;
        }

        return false;
    }

    /**
     * A short-lived, encrypted note that this person got their password right, to swap for a
     * session once they type their code. It carries no session itself.
     */
    public function challengeFor(User $user, string $deviceName): string
    {
        return Crypt::encryptString(json_encode(['user' => $user->id, 'device' => $deviceName, 'expires' => now()->addMinutes(self::CHALLENGE_MINUTES)->timestamp]));
    }

    /**
     * @return array{user: User, device: string}
     *
     * @throws ValidationException
     */
    public function resolveChallenge(string $challenge): array
    {
        try {
            $data = json_decode(Crypt::decryptString($challenge), true, flags: JSON_THROW_ON_ERROR);
        } catch (\Throwable) {
            $data = null;
        }

        $user = is_array($data) && ($data['expires'] ?? 0) >= now()->timestamp ? User::find($data['user'] ?? null) : null;
        if (! $user || ! $user->hasTwoFactor() || ! $user->isActive()) {
            throw ValidationException::withMessages(['code' => 'This sign-in has expired. Please enter your email and password again.']);
        }

        return ['user' => $user, 'device' => (string) ($data['device'] ?? 'web')];
    }

    /**
     * Allows for a phone clock up to 30 seconds out, and refuses a code that was already used.
     */
    private function verifyCode(User $user, string $code): bool
    {
        $code = preg_replace('/\s+/', '', $code) ?? '';
        if (! preg_match('/^\d{6}$/', $code)) {
            return false;
        }

        $key = "two-factor-last:{$user->id}";
        // Passing the last accepted time step (0 at first) makes the library return the step matched.
        $timestep = $this->google2fa->verifyKeyNewer((string) $user->two_factor_secret, $code, (int) Cache::get($key, 0), 1);
        if (! is_int($timestep)) {
            return false;
        }
        Cache::put($key, $timestep, now()->addMinutes(5));

        return true;
    }
}
