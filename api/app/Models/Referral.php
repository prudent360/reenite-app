<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One friend who signed up with a customer's referral code.
 */
#[Fillable(['referrer_id', 'referred_id', 'welcome_coupon_id', 'reward_coupon_id', 'rewarded_at'])]
class Referral extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['rewarded_at' => 'datetime'];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function referrer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'referrer_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function referred(): BelongsTo
    {
        return $this->belongsTo(User::class, 'referred_id');
    }

    /**
     * @return BelongsTo<Coupon, $this>
     */
    public function welcomeCoupon(): BelongsTo
    {
        return $this->belongsTo(Coupon::class, 'welcome_coupon_id');
    }

    /**
     * @return BelongsTo<Coupon, $this>
     */
    public function rewardCoupon(): BelongsTo
    {
        return $this->belongsTo(Coupon::class, 'reward_coupon_id');
    }
}
