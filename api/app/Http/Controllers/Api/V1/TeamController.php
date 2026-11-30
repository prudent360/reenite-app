<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\UserResource;
use App\Models\AccountMember;
use App\Models\User;
use App\Notifications\TeamInviteNotification;
use App\Support\TeamAccess;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Customer teams. Owners invite people to their account and manage them (team.*); members see the
 * accounts shared with them and open one (shared.*).
 */
class TeamController extends Controller
{
    /* ---------- The owner's team ---------- */

    public function index(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->members($request->user())]);
    }

    public function invite(Request $request): JsonResponse
    {
        $owner = $request->user();
        abort_unless($owner->type === User::TYPE_CUSTOMER, 403, 'Teams are for customer accounts.');

        $validated = $request->validate([
            'email' => ['required', 'string', 'lowercase', 'email', 'max:255', Rule::notIn([mb_strtolower($owner->email)])],
            'role' => ['required', Rule::in(AccountMember::ROLES)],
        ], ['email.not_in' => "That's your own email. Invite someone else."]);

        $existing = AccountMember::query()->where('owner_id', $owner->id)->where('email', $validated['email'])->first();
        if ($existing?->isAccepted()) {
            throw ValidationException::withMessages(['email' => "{$validated['email']} is already on your team."]);
        }
        abort_if(! $existing && AccountMember::query()->where('owner_id', $owner->id)->count() >= AccountMember::MAX_PER_ACCOUNT, 422, 'You can have up to '.AccountMember::MAX_PER_ACCOUNT.' people on your team.');

        $invitee = User::query()->where('email', $validated['email'])->first();
        if ($invitee?->isStaff()) {
            throw ValidationException::withMessages(['email' => 'That email belongs to a member of our staff. Invite a personal or work email instead.']);
        }

        $member = $existing ?? new AccountMember(['owner_id' => $owner->id, 'email' => $validated['email'], 'invited_at' => now()]);
        $member->role = $validated['role'];
        $member->save();
        $token = $member->issueInviteToken();

        // Someone without an account yet is emailed at the address given.
        ($invitee ?? (new User)->forceFill(['name' => $validated['email'], 'email' => $validated['email']]))
            ->notify(new TeamInviteNotification($member->setRelation('owner', $owner), $token));

        return response()->json(['data' => $this->members($owner), 'message' => "Invitation sent to {$validated['email']}."], $existing ? 200 : 201);
    }

    public function update(Request $request, AccountMember $member): JsonResponse
    {
        $this->authorizeOwner($request, $member);
        $validated = $request->validate(['role' => ['required', Rule::in(AccountMember::ROLES)]]);
        $member->update($validated);

        return response()->json(['data' => $this->members($request->user()), 'message' => 'Role updated.']);
    }

    /**
     * Removes someone or cancels their invitation. Any session they have in the account ends at once.
     */
    public function destroy(Request $request, AccountMember $member): JsonResponse
    {
        $this->authorizeOwner($request, $member);
        $member->delete();

        return response()->json(['data' => $this->members($request->user()), 'message' => "{$member->email} no longer has access to your account."]);
    }

    /* ---------- Invitations ---------- */

    /**
     * What the invitation page shows before the person signs in.
     */
    public function showInvitation(string $token): JsonResponse
    {
        $member = $this->invitation($token);

        return response()->json(['data' => [
            'owner_name' => $member->owner->name,
            'email' => $member->email,
            'role' => $member->role,
            'role_label' => AccountMember::roleLabel($member->role),
            'has_account' => User::query()->where('email', $member->email)->where('status', '!=', User::STATUS_GUEST)->exists(),
        ]]);
    }

    public function acceptInvitation(Request $request, string $token): JsonResponse
    {
        $member = $this->invitation($token);
        $user = $request->user();

        abort_if(TeamAccess::member($request) !== null, 403, 'Go back to your own account to accept invitations.');
        abort_unless(mb_strtolower($user->email) === $member->email, 403, "This invitation was sent to {$member->email}. Sign in with that email to accept it.");
        abort_if($user->isStaff(), 403, 'Staff accounts can\'t join customer teams.');

        $member->forceFill(['user_id' => $user->id, 'accepted_at' => now(), 'invite_token_hash' => null])->save();

        return response()->json(['message' => "You can now use {$member->owner->name}'s account.", 'data' => $this->sharedWith($user)]);
    }

    /* ---------- Accounts shared with me ---------- */

    public function shared(Request $request): JsonResponse
    {
        return response()->json(['data' => $this->sharedWith($request->user())]);
    }

    /**
     * Opens the owner's account: a token for the owner, marked with this membership, that expires
     * after a few hours. The web app keeps the member's own session aside, like staff sign-in.
     */
    public function open(Request $request, AccountMember $member): JsonResponse
    {
        abort_unless($member->user_id === $request->user()->id && $member->isAccepted(), 404);
        abort_if(TeamAccess::member($request) !== null, 403, 'Go back to your own account first.');
        $owner = $member->owner;
        abort_unless($owner->isActive(), 403, "{$owner->name}'s account isn't active at the moment.");

        $token = $owner->createToken(AccountMember::TOKEN_NAME, ['*'], now()->addHours(AccountMember::SESSION_HOURS));
        $token->accessToken->forceFill(['account_member_id' => $member->id])->save();
        $member->forceFill(['last_opened_at' => now()])->save();

        return response()->json([
            'token' => $token->plainTextToken,
            'user' => new UserResource($owner),
            'expires_at' => $token->accessToken->expires_at->toIso8601String(),
        ]);
    }

    public function leave(Request $request, AccountMember $member): Response
    {
        abort_unless($member->user_id === $request->user()->id, 404);
        $member->delete();

        return response()->noContent();
    }

    /**
     * Ends a member's session in someone's account. The web app then puts their own session back.
     */
    public function endAccess(Request $request): Response
    {
        abort_if(TeamAccess::member($request) === null, 404);
        $request->user()->currentAccessToken()->delete();

        return response()->noContent();
    }

    private function invitation(string $token): AccountMember
    {
        $member = AccountMember::findByInviteToken($token);
        abort_if(! $member || $member->inviteExpired(), 404, 'This invitation has expired or was cancelled. Ask for a new one.');

        return $member->load('owner');
    }

    private function authorizeOwner(Request $request, AccountMember $member): void
    {
        abort_unless($member->owner_id === $request->user()->id, 404);
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function members(User $owner): array
    {
        return AccountMember::query()->where('owner_id', $owner->id)->with('user')->orderBy('created_at')->get()->map(fn (AccountMember $member) => [
            'id' => $member->id,
            'email' => $member->email,
            'name' => $member->user?->name,
            'role' => $member->role,
            'role_label' => AccountMember::roleLabel($member->role),
            'status' => $member->isAccepted() ? 'active' : ($member->inviteExpired() ? 'expired' : 'invited'),
            'invited_at' => $member->invited_at->toIso8601String(),
            'last_opened_at' => $member->last_opened_at?->toIso8601String(),
        ])->all();
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function sharedWith(User $user): array
    {
        return AccountMember::query()->where('user_id', $user->id)->whereNotNull('accepted_at')->with('owner')->get()->map(fn (AccountMember $member) => [
            'id' => $member->id,
            'owner_name' => $member->owner->name,
            'owner_email' => $member->owner->email,
            'role' => $member->role,
            'role_label' => AccountMember::roleLabel($member->role),
            'last_opened_at' => $member->last_opened_at?->toIso8601String(),
        ])->all();
    }
}
