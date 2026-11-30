<?php

namespace App\Models;

use Database\Factories\AccountMemberFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * Someone the account owner has invited to use their account.
 *
 * Managers can do everything the owner can except change their sign-in details, saved cards,
 * signatures and team. Viewers can look but not change anything.
 */
#[Fillable(['owner_id', 'user_id', 'email', 'role', 'invited_at', 'accepted_at'])]
#[Hidden(['invite_token_hash'])]
class AccountMember extends Model
{
    /** @use HasFactory<AccountMemberFactory> */
    use HasFactory;

    public const MANAGER = 'manager';

    public const VIEWER = 'viewer';

    public const ROLES = [self::MANAGER, self::VIEWER];

    /** Invitations stop working after this many days; the owner can send a new one. */
    public const INVITE_DAYS = 7;

    public const MAX_PER_ACCOUNT = 10;

    /** How long a member stays in the owner's account before opening it again. */
    public const SESSION_HOURS = 12;

    public const TOKEN_NAME = 'team-access';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'invited_at' => 'datetime',
            'accepted_at' => 'datetime',
            'last_opened_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function owner(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isAccepted(): bool
    {
        return $this->accepted_at !== null && $this->user_id !== null;
    }

    public function inviteExpired(): bool
    {
        return $this->invited_at->copy()->addDays(self::INVITE_DAYS)->isPast();
    }

    public static function roleLabel(string $role): string
    {
        return $role === self::MANAGER ? 'Manager' : 'Viewer';
    }

    /**
     * Makes a new invitation link token and keeps only its hash. Returns the plain token for the email.
     */
    public function issueInviteToken(): string
    {
        $token = Str::random(48);
        $this->forceFill(['invite_token_hash' => hash('sha256', $token), 'invited_at' => now()])->save();

        return $token;
    }

    public static function findByInviteToken(string $token): ?self
    {
        return self::query()->where('invite_token_hash', hash('sha256', $token))->whereNull('accepted_at')->first();
    }
}
