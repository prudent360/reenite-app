<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Coupon;
use App\Models\Referral;
use App\Payments\ReferralProgram;
use App\Support\FrontendLinks;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * The customer's Refer a friend page, and the banner on the sign-up page for a referral link.
 */
class ReferralController extends Controller
{
    public function __construct(private ReferralProgram $program) {}

    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $settings = $this->program->settings();
        if (! $settings['enabled']) {
            return response()->json(['data' => ['enabled' => false]]);
        }

        $code = $this->program->codeFor($user);
        $referrals = Referral::query()->where('referrer_id', $user->id)->with('referred')->latest()->get();
        $coupons = Coupon::query()->where('user_id', $user->id)->withCount('liveRedemptions')->latest('id')->get();

        return response()->json(['data' => [
            'enabled' => true,
            'code' => $code,
            'link' => FrontendLinks::signUpWithReferral($code),
            'friend_amount' => $settings['friend_amount'],
            'referrer_amount' => $settings['referrer_amount'],
            'min_spend' => $settings['min_spend'],
            'referred' => $referrals->map(fn (Referral $referral) => [
                'name' => Str::before(trim((string) $referral->referred?->name), ' '),
                'joined_at' => $referral->created_at?->toIso8601String(),
                'rewarded' => $referral->rewarded_at !== null,
            ])->values(),
            'earned' => $referrals->whereNotNull('rewarded_at')->count() * $settings['referrer_amount'],
            'coupons' => $coupons->map(fn (Coupon $coupon) => [
                'code' => $coupon->code,
                'description' => $coupon->description,
                'amount' => $coupon->discount_value,
                'min_spend' => $coupon->min_spend,
                'expires_at' => $coupon->expires_at?->toIso8601String(),
                'status' => $coupon->live_redemptions_count > 0 ? 'used' : ($coupon->expires_at?->isPast() ? 'expired' : 'available'),
            ])->values(),
        ]]);
    }

    /**
     * Who sent the link, for the sign-up page. Only a first name, and only for a valid code.
     */
    public function lookup(string $code): JsonResponse
    {
        $referrer = $this->program->referrerFor($code);
        abort_unless($referrer, 404, 'That referral link isn\'t valid any more, but you can still sign up.');

        return response()->json(['data' => [
            'referrer_first_name' => Str::before(trim($referrer->name), ' '),
            'friend_amount' => $this->program->settings()['friend_amount'],
            'min_spend' => $this->program->settings()['min_spend'],
        ]]);
    }
}
