<?php

namespace App\Support;

use App\Models\AccountMember;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;

/**
 * A team member using a customer's account. Their token is the owner's, marked with the membership
 * it was opened from (account_member_id), so removing the member deletes it at once.
 */
class TeamAccess
{
    /**
     * Owner-only things: sign-in details, saved cards, signatures, auto-renewal and the team itself.
     *
     * @var list<string>
     */
    public const BLOCKED_ROUTES = ['v1.profile.*', 'v1.agreements.sign', 'v1.billing.cards.*', 'v1.plans.auto-renew', 'v1.team.*'];

    /**
     * What a viewer may still send besides reading: leaving, signing out and marking notifications read.
     *
     * @var list<string>
     */
    public const VIEWER_ALLOWED_WRITES = ['v1.auth.team-access.destroy', 'v1.auth.logout', 'v1.notifications.*'];

    public static function member(Request $request): ?AccountMember
    {
        $token = $request->user()?->currentAccessToken();
        if (! $token instanceof PersonalAccessToken || empty($token->account_member_id)) {
            return null;
        }

        return AccountMember::query()->with('user')->find($token->account_member_id);
    }
}
