<?php

namespace App\Http\Controllers\Api\V1\Auth;

use App\Enums\Role;
use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\ActivityLog;
use App\Models\User;
use App\Payments\ReferralProgram;
use App\Support\Impersonation;
use App\Support\TwoFactor;
use Illuminate\Auth\Events\Registered;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function register(Request $request): JsonResponse
    {
        // Someone who booked as a guest can register with the same email and keep their bookings.
        $guest = User::where('email', mb_strtolower((string) $request->input('email')))->where('status', User::STATUS_GUEST)->first();

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'string', 'lowercase', 'email', 'max:255', Rule::unique('users', 'email')->ignore($guest?->id)],
            'phone' => ['nullable', 'string', 'max:20', 'regex:/^\+?[0-9\s-]{7,20}$/', Rule::unique('users', 'phone')->ignore($guest?->id)],
            'password' => ['required', 'confirmed', Password::defaults()],
            'device_name' => ['nullable', 'string', 'max:100'],
            'referral_code' => ['nullable', 'string', 'max:20'],
        ]);

        $details = [
            'name' => $validated['name'],
            'phone' => $validated['phone'] ?? $guest?->phone,
            'password' => $validated['password'],
            'status' => User::STATUS_ACTIVE,
        ];

        if ($guest) {
            $guest->update($details);
            $user = $guest;
        } else {
            $user = User::create($details + ['email' => $validated['email'], 'type' => User::TYPE_CUSTOMER]);
            $user->assignRole(Role::Customer->value);
        }

        event(new Registered($user));
        app(ReferralProgram::class)->recordSignUp($user, $validated['referral_code'] ?? null);

        return $this->tokenResponse($user, $validated['device_name'] ?? 'web', Response::HTTP_CREATED);
    }

    public function login(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'email' => ['required', 'string', 'email'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);

        $user = User::where('email', strtolower($validated['email']))->first();

        if ($user?->isGuest()) {
            throw ValidationException::withMessages([
                'email' => 'You booked with this email as a guest. Create an account with it to sign in and see your bookings.',
            ]);
        }

        if (! $user || ! Hash::check($validated['password'], $user->password)) {
            ActivityLog::record(ActivityLog::LOGIN_FAILED, 'Failed sign-in', $user, $request, [
                'properties' => ['email' => strtolower($validated['email'])],
            ]);

            throw ValidationException::withMessages([
                'email' => 'These credentials do not match our records.',
            ]);
        }

        if (! $user->isActive()) {
            throw ValidationException::withMessages([
                'email' => 'This account has been suspended. Please contact Reenite support.',
            ]);
        }

        // Two-step sign-in: no session yet, just a short-lived note to swap for one with their code.
        if ($user->hasTwoFactor()) {
            return response()->json([
                'two_factor' => true,
                'challenge' => app(TwoFactor::class)->challengeFor($user, $validated['device_name'] ?? 'web'),
            ]);
        }

        return $this->signIn($user, $request, $validated['device_name'] ?? 'web');
    }

    /**
     * Second step of sign-in: the code from the authenticator app, or a recovery code.
     */
    public function twoFactorChallenge(Request $request, TwoFactor $twoFactor): JsonResponse
    {
        $validated = $request->validate([
            'challenge' => ['required', 'string', 'max:2000'],
            'code' => ['required_without:recovery_code', 'nullable', 'string', 'max:10'],
            'recovery_code' => ['required_without:code', 'nullable', 'string', 'max:30'],
        ]);
        ['user' => $user, 'device' => $device] = $twoFactor->resolveChallenge($validated['challenge']);

        // Per account as well as per address: five wrong codes locks two-step sign-in for 15 minutes.
        $limiter = "two-factor-challenge:{$user->id}";
        if (RateLimiter::tooManyAttempts($limiter, 5)) {
            throw ValidationException::withMessages(['code' => 'Too many wrong codes. Try again in '.ceil(RateLimiter::availableIn($limiter) / 60).' minutes.']);
        }

        if (! $twoFactor->passes($user, $validated['code'] ?? null, $validated['recovery_code'] ?? null)) {
            RateLimiter::hit($limiter, 15 * 60);
            ActivityLog::record(ActivityLog::LOGIN_FAILED, 'Wrong two-step sign-in code', $user, $request);

            throw ValidationException::withMessages([
                filled($validated['code'] ?? null) ? 'code' : 'recovery_code' => filled($validated['code'] ?? null)
                    ? "That code isn't right. Use the newest code from your authenticator app."
                    : "That recovery code isn't right, or it has already been used.",
            ]);
        }

        RateLimiter::clear($limiter);

        return $this->signIn($user, $request, $device);
    }

    private function signIn(User $user, Request $request, string $deviceName): JsonResponse
    {
        $user->forceFill(['last_login_at' => now()])->save();
        ActivityLog::record(ActivityLog::LOGIN, 'Signed in', $user, $request);

        return $this->tokenResponse($user, $deviceName);
    }

    public function me(Request $request): UserResource
    {
        return new UserResource($request->user());
    }

    public function logout(Request $request): Response
    {
        $request->user()->currentAccessToken()?->delete();
        ActivityLog::record(ActivityLog::LOGOUT, 'Signed out', $request->user(), $request);

        return response()->noContent();
    }

    /**
     * Ends a staff member's session as a customer. The web app then returns them to their own session.
     */
    public function stopImpersonating(Request $request): Response
    {
        abort_if(Impersonation::staff($request) === null, 404);

        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }

    private function tokenResponse(User $user, string $deviceName, int $status = Response::HTTP_OK): JsonResponse
    {
        $token = $user->createToken($deviceName)->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => new UserResource($user),
        ], $status);
    }
}
