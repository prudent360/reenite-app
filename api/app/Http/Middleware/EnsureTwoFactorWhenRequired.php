<?php

namespace App\Http\Middleware;

use App\Support\Impersonation;
use App\Support\TwoFactor;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * When admins require two-step sign-in for staff, staff who haven't set it up can't use the admin
 * API until they do. The web app sends them to the setup page.
 */
class EnsureTwoFactorWhenRequired
{
    public function __construct(private TwoFactor $twoFactor) {}

    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && Impersonation::staff($request) === null && $this->twoFactor->isRequiredFor($user) && ! $user->hasTwoFactor()) {
            return response()->json([
                'message' => 'Set up two-step sign-in to keep using the admin area.',
                'code' => 'two_factor_setup_required',
            ], Response::HTTP_FORBIDDEN);
        }

        return $next($request);
    }
}
