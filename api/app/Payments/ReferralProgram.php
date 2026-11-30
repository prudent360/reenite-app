<?php

namespace App\Payments;

use App\Enums\EmailTemplateKey;
use App\Models\Coupon;
use App\Models\Invoice;
use App\Models\Referral;
use App\Models\User;
use App\Notifications\ReferralNotification;
use App\Support\Settings;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Refer a friend. A customer shares their link; the friend gets a welcome discount when they sign
 * up, and the customer gets a reward when the friend first pays. Both are personal, single-use
 * coupons, so they work at every checkout like any other code. Amounts are in kobo.
 */
class ReferralProgram
{
    public function __construct(private Settings $settings) {}

    /**
     * @return array{enabled: bool, friend_amount: int, referrer_amount: int, min_spend: int, expires_days: int}
     */
    public function settings(): array
    {
        return [
            'enabled' => (bool) $this->settings->get('referrals.enabled', false),
            'friend_amount' => (int) $this->settings->get('referrals.friend_amount', 200000),
            'referrer_amount' => (int) $this->settings->get('referrals.referrer_amount', 200000),
            'min_spend' => (int) $this->settings->get('referrals.min_spend', 1000000),
            'expires_days' => (int) $this->settings->get('referrals.expires_days', 90),
        ];
    }

    public function isEnabled(): bool
    {
        return $this->settings()['enabled'];
    }

    /**
     * The customer's own code, made the first time it's asked for, e.g. "ADA7K2Q".
     */
    public function codeFor(User $user): string
    {
        if ($user->referral_code) {
            return $user->referral_code;
        }

        $prefix = Str::upper(Str::substr(preg_replace('/[^A-Za-z]/', '', Str::ascii($user->name)) ?: 'REF', 0, 4));
        do {
            $code = $prefix.Str::upper(Str::random(4));
        } while (User::query()->where('referral_code', $code)->exists() || preg_match('/[0O1I]/', Str::substr($code, -4)));

        $user->forceFill(['referral_code' => $code])->save();

        return $code;
    }

    public function referrerFor(?string $code): ?User
    {
        if (! filled($code) || ! $this->isEnabled()) {
            return null;
        }

        return User::query()
            ->where('referral_code', Str::upper(trim((string) $code)))
            ->where('type', User::TYPE_CUSTOMER)
            ->where('status', User::STATUS_ACTIVE)
            ->first();
    }

    /**
     * Links a new customer to whoever referred them and sends their welcome discount.
     * Does nothing for an unknown code, their own code, or someone already referred.
     */
    public function recordSignUp(User $newCustomer, ?string $code): ?Referral
    {
        $referrer = $this->referrerFor($code);
        if (! $referrer || $referrer->is($newCustomer) || Referral::query()->where('referred_id', $newCustomer->id)->exists()) {
            return null;
        }

        $settings = $this->settings();
        $referral = DB::transaction(function () use ($referrer, $newCustomer, $settings) {
            $newCustomer->forceFill(['referred_by_id' => $referrer->id])->save();
            $coupon = $settings['friend_amount'] > 0 ? $this->issueCoupon($newCustomer, $settings['friend_amount'], 'WELCOME', "Referral welcome from {$referrer->name}") : null;

            return Referral::create(['referrer_id' => $referrer->id, 'referred_id' => $newCustomer->id, 'welcome_coupon_id' => $coupon?->id]);
        });

        if ($referral->welcome_coupon_id) {
            // A mail failure must never stop the sign-up; the code also shows on their Refer page.
            rescue(fn () => $newCustomer->notify(new ReferralNotification(EmailTemplateKey::ReferralWelcome, $referral->load('welcomeCoupon', 'referrer'), $settings)));
        }

        return $referral;
    }

    /**
     * Rewards the referrer the first time the friend pays real money (not an invoice a code fully covered).
     */
    public function rewardIfDue(Invoice $invoice): void
    {
        if ($invoice->amount_paid <= 0 || ! $this->isEnabled()) {
            return;
        }

        $settings = $this->settings();
        $referral = DB::transaction(function () use ($invoice, $settings) {
            $referral = Referral::query()->where('referred_id', $invoice->user_id)->whereNull('rewarded_at')->lockForUpdate()->first();
            if (! $referral || ! $referral->referrer?->isActive()) {
                return null;
            }

            $coupon = $settings['referrer_amount'] > 0
                ? $this->issueCoupon($referral->referrer, $settings['referrer_amount'], 'THANKS', "Referral reward for {$referral->referred->name}")
                : null;
            $referral->update(['reward_coupon_id' => $coupon?->id, 'rewarded_at' => now()]);

            return $coupon ? $referral : null;
        });

        // Runs while a payment is being confirmed, so a mail failure must not get in the way.
        if ($referral) {
            rescue(fn () => $referral->referrer->notify(new ReferralNotification(EmailTemplateKey::ReferralReward, $referral->load('rewardCoupon', 'referred'), $settings)));
        }
    }

    private function issueCoupon(User $owner, int $amount, string $prefix, string $description): Coupon
    {
        do {
            $code = $prefix.'-'.Str::upper(Str::random(6));
        } while (Coupon::query()->where('code', $code)->exists());

        $settings = $this->settings();

        return Coupon::create([
            'user_id' => $owner->id,
            'code' => $code,
            'description' => $description,
            'discount_type' => Coupon::FIXED,
            'discount_value' => $amount,
            'min_spend' => $settings['min_spend'] > 0 ? $settings['min_spend'] : null,
            'applies_to' => 'all',
            'max_uses' => 1,
            'max_uses_per_customer' => 1,
            'expires_at' => now()->addDays(max(1, $settings['expires_days']))->endOfDay(),
            'is_active' => true,
        ]);
    }
}
