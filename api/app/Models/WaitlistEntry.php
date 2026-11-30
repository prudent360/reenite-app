<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Someone waiting for a space at a time that was fully booked.
 */
#[Fillable(['user_id', 'space_id', 'starts_at', 'ends_at', 'seats', 'status', 'notified_at'])]
class WaitlistEntry extends Model
{
    public const WAITING = 'waiting';

    /** Told a spot opened up. They may still be waiting if someone else booked it first. */
    public const NOTIFIED = 'notified';

    public const CANCELLED = 'cancelled';

    public const MAX_PER_CUSTOMER = 5;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'starts_at' => 'datetime',
            'ends_at' => 'datetime',
            'notified_at' => 'datetime',
            'seats' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return BelongsTo<Space, $this>
     */
    public function space(): BelongsTo
    {
        return $this->belongsTo(Space::class);
    }

    /**
     * Still waiting (or told once, and still interested) for a time that hasn't started.
     *
     * @param  Builder<self>  $query
     */
    public function scopeActive(Builder $query): void
    {
        $query->whereIn('status', [self::WAITING, self::NOTIFIED])->where('starts_at', '>', now());
    }
}
