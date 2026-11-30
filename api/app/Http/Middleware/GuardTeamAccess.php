<?php

namespace App\Http\Middleware;

use App\Models\AccountMember;
use App\Support\TeamAccess;
use Closure;
use Illuminate\Http\Request;
use Laravel\Sanctum\PersonalAccessToken;
use Symfony\Component\HttpFoundation\Response;

/**
 * Applies to team members using someone's account: ends the session if they've been removed or
 * suspended, keeps them out of owner-only pages, and keeps viewers read-only.
 */
class GuardTeamAccess
{
    public function handle(Request $request, Closure $next): Response
    {
        $owner = $request->user('sanctum');
        $token = $owner?->currentAccessToken();

        if (! $token instanceof PersonalAccessToken || empty($token->account_member_id)) {
            return $next($request);
        }

        $member = AccountMember::query()->with('user')->find($token->account_member_id);
        if (! $member || ! $member->isAccepted() || ! $member->user?->isActive() || ! $owner->isActive()) {
            $token->delete();
            abort(401, 'Your access to this account has ended.');
        }

        abort_if($request->routeIs(...TeamAccess::BLOCKED_ROUTES), 403, "Only {$owner->name} can do this from their own account.");

        $writing = ! in_array($request->method(), ['GET', 'HEAD', 'OPTIONS'], true);
        abort_if(
            $writing && $member->role === AccountMember::VIEWER && ! $request->routeIs(...TeamAccess::VIEWER_ALLOWED_WRITES),
            403,
            "You can view {$owner->name}'s account but not make changes. Ask them to make you a manager.",
        );

        return $next($request);
    }
}
