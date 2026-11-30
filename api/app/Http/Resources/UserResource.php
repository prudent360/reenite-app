<?php

namespace App\Http\Resources;

use App\Enums\Role;
use App\Models\AccountMember;
use App\Models\User;
use App\Support\Impersonation;
use App\Support\Sms;
use App\Support\TeamAccess;
use App\Support\TwoFactor;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

/**
 * @mixin User
 */
class UserResource extends JsonResource
{
    /**
     * Transform the resource into an array.
     *
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        // Strict mode forbids lazy loading; staff need roles with their permissions.
        $this->resource->loadMissing($this->isStaff() ? ['roles.permissions', 'permissions'] : ['roles']);

        $roles = $this->getRoleNames();

        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone' => $this->phone,
            'phone_verified' => $this->phone_verified_at !== null,
            // Only for the signed-in user's own account: whether texts can be sent to verify their number.
            'can_verify_phone' => $this->when($request->user()?->is($this->resource) === true, fn () => app(Sms::class)->isConfigured()),
            'whatsapp_updates' => $this->whatsapp_opt_in_at !== null,
            'type' => $this->type,
            'status' => $this->status,
            'avatar_url' => $this->avatar_path ? Storage::url($this->avatar_path) : null,
            'email_verified' => $this->hasVerifiedEmail(),
            'must_change_password' => (bool) $this->must_change_password,
            'two_factor_enabled' => $this->hasTwoFactor(),
            // Own account only: whether admins require two-step sign-in for this account.
            'two_factor_required' => $this->when($request->user()?->is($this->resource) === true, fn () => app(TwoFactor::class)->isRequiredFor($this->resource)),
            // Own account only: staff must set up two-step sign-in before using the admin area.
            'must_set_up_two_factor' => $this->when(
                $request->user()?->is($this->resource) === true,
                fn () => ! $this->hasTwoFactor() && Impersonation::staff($request) === null && app(TwoFactor::class)->isRequiredFor($this->resource),
            ),
            'roles' => $roles->map(fn (string $name) => [
                'name' => $name,
                'label' => Role::tryFrom($name)?->label() ?? $name,
            ])->values(),
            'permissions' => $this->when(
                $this->isStaff(),
                fn () => $this->isSuperAdmin() ? ['*'] : $this->getAllPermissions()->pluck('name')->values(),
            ),
            // Set when a staff member is signed in as this customer, so the app can show who and offer a way back.
            'signed_in_by' => $this->when($request->user()?->is($this->resource) === true, function () use ($request) {
                $staff = Impersonation::staff($request);

                return $staff ? ['id' => $staff->id, 'name' => $staff->name] : null;
            }),
            // Set when a team member is using this account, so the app can show who and offer a way back.
            'team_access' => $this->when($request->user()?->is($this->resource) === true, function () use ($request) {
                $member = TeamAccess::member($request);

                return $member ? ['member_name' => $member->user?->name, 'role' => $member->role, 'role_label' => AccountMember::roleLabel($member->role)] : null;
            }),
            'last_login_at' => $this->last_login_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
