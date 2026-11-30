<?php

namespace App\Http\Controllers\Api\V1\Admin\Settings;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\User;
use App\Support\Settings;
use App\Support\TwoFactor;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Admin > Settings > Security: require two-step sign-in for staff, see who has it, and switch it off
 * for someone who has lost their phone and recovery codes.
 */
class SecuritySettingsController extends Controller
{
    public function __construct(private Settings $settings, private TwoFactor $twoFactor) {}

    public function show(): JsonResponse
    {
        return response()->json(['data' => $this->current()]);
    }

    public function update(Request $request): JsonResponse
    {
        $validated = $request->validate(['require_staff_two_factor' => ['required', 'boolean']]);
        abort_if(
            $validated['require_staff_two_factor'] && ! $request->user()->hasTwoFactor(),
            422,
            'Set up two-step sign-in on your own account first (Profile > Two-step sign-in), so you are not locked out.',
        );

        $this->settings->set('security.require_staff_two_factor', $validated['require_staff_two_factor']);

        return response()->json([
            'data' => $this->current(),
            'message' => $validated['require_staff_two_factor'] ? 'Two-step sign-in is now required for all staff.' : 'Two-step sign-in is now optional for staff.',
        ]);
    }

    /**
     * Switches two-step sign-in off for one staff member. They set it up again at their next sign-in if it's required.
     */
    public function resetTwoFactor(Request $request, User $user): JsonResponse
    {
        abort_unless($user->isStaff(), 404);
        abort_if($user->is($request->user()), 422, 'Switch your own two-step sign-in off from your profile.');

        $this->twoFactor->disable($user);
        $user->tokens()->delete();
        ActivityLog::record(ActivityLog::ADMIN_CHANGE, "Reset two-step sign-in for {$user->name}", $request->user(), $request);

        return response()->json(['data' => $this->current(), 'message' => "Two-step sign-in reset for {$user->name}. They've been signed out everywhere."]);
    }

    /**
     * @return array<string, mixed>
     */
    private function current(): array
    {
        $staff = User::query()->where('type', User::TYPE_STAFF)->orderBy('name')->get();

        return [
            'require_staff_two_factor' => (bool) $this->settings->get('security.require_staff_two_factor', false),
            'staff' => $staff->map(fn (User $user) => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'status' => $user->status,
                'two_factor_enabled' => $user->hasTwoFactor(),
                'two_factor_since' => $user->two_factor_confirmed_at?->toIso8601String(),
            ])->values(),
        ];
    }
}
