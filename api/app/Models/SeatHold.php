<?php

namespace App\Models;

use DateTimeInterface;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A seat staff have reserved, for a customer (`user_id`) or just set aside (no customer), from
 * `starts_at` until `ends_at`, or until removed when `ends_at` is null.
 */
#[Fillable(['space_seat_id', 'user_id', 'note', 'starts_at', 'ends_at', 'created_by'])]
class SeatHold extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['starts_at' => 'datetime', 'ends_at' => 'datetime'];
    }

    /**
     * @return BelongsTo<SpaceSeat, $this>
     */
    public function seat(): BelongsTo
    {
        return $this->belongsTo(SpaceSeat::class, 'space_seat_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Holds covering any part of the given time.
     *
     * @param  Builder<self>  $query
     */
    public function scopeOverlapping(Builder $query, DateTimeInterface $startsAt, DateTimeInterface $endsAt): void
    {
        $query->where('starts_at', '<', $endsAt)->where(fn (Builder $open) => $open->whereNull('ends_at')->orWhere('ends_at', '>', $startsAt));
    }

    /**
     * Holds that haven't finished yet.
     *
     * @param  Builder<self>  $query
     */
    public function scopeCurrent(Builder $query): void
    {
        $query->where(fn (Builder $open) => $open->whereNull('ends_at')->orWhere('ends_at', '>', now()));
    }
}
