<?php

namespace App\Notifications;

use App\Enums\EmailTemplateKey;
use App\Models\Coupon;
use App\Models\Referral;
use App\Models\User;
use App\Support\FrontendLinks;
use App\Support\Money;

/**
 * Referral emails: the friend's welcome code, and the referrer's reward code.
 */
class ReferralNotification extends TemplatedNotification
{
    /**
     * @param  array{min_spend: int}  $settings
     */
    public function __construct(public EmailTemplateKey $key, public Referral $referral, public array $settings) {}

    public function template(): EmailTemplateKey
    {
        return $this->key;
    }

    /**
     * @return array<string, string>
     */
    protected function variables(User $notifiable): array
    {
        $coupon = $this->key === EmailTemplateKey::ReferralWelcome ? $this->referral->welcomeCoupon : $this->referral->rewardCoupon;

        return [
            'referrer_name' => (string) $this->referral->referrer?->name,
            'friend_name' => (string) $this->referral->referred?->name,
            'coupon_code' => (string) $coupon?->code,
            'amount' => Money::format((int) $coupon?->discount_value),
            'min_spend' => $coupon instanceof Coupon && $coupon->min_spend ? 'purchases of '.Money::format($coupon->min_spend).' or more' : 'any purchase',
            'expires_on' => (string) $coupon?->expires_at?->timezone((string) config('app.display_timezone'))->format('j F Y'),
        ];
    }

    protected function actionUrl(User $notifiable): string
    {
        return $this->key === EmailTemplateKey::ReferralReward ? FrontendLinks::referrals() : FrontendLinks::base();
    }
}
