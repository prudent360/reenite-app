<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Support\TwoFactor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Settings > Two-step sign-in: set up an authenticator app, see new recovery codes, or switch it off.
 * Each change asks for the password again, so an unlocked, unattended laptop isn't enough.
 */
class TwoFactorController extends Controller
{
    public function __construct(private TwoFactor $twoFactor) {}

    public function start(Request $request): JsonResponse
    {
        $request->validate(['password' => ['required', 'current_password']]);
        abort_if($request->user()->hasTwoFactor(), 409, 'Two-step sign-in is already on.');

        return response()->json(['data' => $this->twoFactor->start($request->user())]);
    }

    public function confirm(Request $request): JsonResponse
    {
        $validated = $request->validate(['code' => ['required', 'string', 'max:10']]);
        abort_if($request->user()->hasTwoFactor(), 409, 'Two-step sign-in is already on.');

        $codes = $this->twoFactor->confirm($request->user(), $validated['code']);

        return response()->json([
            'message' => 'Two-step sign-in is on.',
            'recovery_codes' => $codes,
            'user' => new UserResource($request->user()),
        ]);
    }

    public function recoveryCodes(Request $request): JsonResponse
    {
        $request->validate(['password' => ['required', 'current_password']]);
        abort_unless($request->user()->hasTwoFactor(), 409, 'Two-step sign-in is off.');

        return response()->json(['message' => 'New recovery codes made. The old ones no longer work.', 'recovery_codes' => $this->twoFactor->regenerateRecoveryCodes($request->user())]);
    }

    public function destroy(Request $request): JsonResponse
    {
        $request->validate(['password' => ['required', 'current_password']]);
        abort_if($this->twoFactor->isRequiredFor($request->user()), 422, 'Two-step sign-in is required for staff accounts, so it can\'t be switched off.');

        $this->twoFactor->disable($request->user());

        return response()->json(['message' => 'Two-step sign-in is off.', 'user' => new UserResource($request->user())]);
    }
}
