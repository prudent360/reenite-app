<?php

namespace App\Http\Controllers\Api\V1\Admin\Settings;

use App\Enums\InvoiceStatus;
use App\Http\Controllers\Controller;
use App\Models\Coupon;
use App\Models\CouponRedemption;
use App\Models\Referral;
use App\Payments\ReferralProgram;
use App\Support\Settings;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Admin > Settings > Referrals: switch the programme on, set the amounts, and see how it's doing.
 */
class ReferralSettingsController extends Controller
{
    public function __construct(private Settings $settings, private ReferralProgram $program) {}

    public function show(): JsonResponse
    {
        return response()->json(['data' => $this->current()]);
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'friend_amount' => ['required', 'integer', 'min:0', 'max:100000000'],
            'referrer_amount' => ['required', 'integer', 'min:0', 'max:100000000'],
            'min_spend' => ['required', 'integer', 'min:0', 'max:1000000000'],
            'expires_days' => ['required', 'integer', 'min:1', 'max:730'],
        ]);
        abort_if($validated['min_spend'] > 0 && $validated['min_spend'] < max($validated['friend_amount'], $validated['referrer_amount']), 422, 'The minimum spend should be at least the discount, or 0 for no minimum.');

        foreach ($validated as $key => $value) {
            $this->settings->set("referrals.{$key}", $value);
        }

        return response()->json(['data' => $this->current(), 'message' => 'Referral settings saved.']);
    }

    /**
     * @return array<string, mixed>
     */
    private function current(): array
    {
        $codes = Coupon::query()->whereNotNull('user_id')->where(fn ($query) => $query->where('code', 'like', 'WELCOME-%')->orWhere('code', 'like', 'THANKS-%'));

        return $this->program->settings() + [
            'stats' => [
                'referred' => Referral::query()->count(),
                'rewarded' => Referral::query()->whereNotNull('rewarded_at')->count(),
                'codes_used' => CouponRedemption::query()->whereIn('coupon_id', (clone $codes)->select('id'))->whereHas('invoice', fn ($invoice) => $invoice->where('status', InvoiceStatus::Paid->value))->count(),
                'discount_given' => (int) CouponRedemption::query()->whereIn('coupon_id', (clone $codes)->select('id'))->whereHas('invoice', fn ($invoice) => $invoice->where('status', InvoiceStatus::Paid->value))->sum('amount'),
            ],
        ];
    }
}
