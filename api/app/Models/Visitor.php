<?php

namespace App\Models;

use Database\Factories\VisitorFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * A guest a member expects. The member shares the pass link (by token); the front desk finds the
 * guest by name or code and signs them in and out.
 */
#[Fillable(['user_id', 'location_id', 'name', 'phone', 'purpose', 'visit_date', 'code', 'token', 'arrived_at', 'signed_in_by', 'left_at', 'cancelled_at', 'created_by'])]
#[Hidden(['token'])]
class Visitor extends Model
{
    /** @use HasFactory<VisitorFactory> */
    use HasFactory;

    /** How many guests a member can expect on one day. */
    public const MAX_PER_DAY = 10;

    /** How far ahead a visit can be registered. */
    public const MAX_DAYS_AHEAD = 30;

    protected static function booted(): void
    {
        static::creating(function (Visitor $visitor) {
            $visitor->code ??= self::newCode();
            $visitor->token ??= Str::random(40);
        });
    }

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'visit_date' => 'date',
            'arrived_at' => 'datetime',
            'left_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    /**
     * Short code the guest shows at the desk. Avoids look-alike characters.
     */
    public static function newCode(): string
    {
        do {
            $code = collect(range(1, 6))->map(fn () => Str::of('ABCDEFGHJKMNPQRSTUVWXYZ23456789')->charAt(random_int(0, 30)))->implode('');
        } while (self::where('code', $code)->exists());

        return $code;
    }

    /**
     * expected, here, left or cancelled. A guest who never came is "missed" once the day is over.
     */
    public function status(): string
    {
        return match (true) {
            $this->cancelled_at !== null => 'cancelled',
            $this->left_at !== null => 'left',
            $this->arrived_at !== null => 'here',
            $this->visit_date->toDateString() < now()->timezone((string) config('app.display_timezone'))->toDateString() => 'missed',
            default => 'expected',
        };
    }

    /**
     * @param  Builder<Visitor>  $query
     */
    public function scopeNotCancelled(Builder $query): void
    {
        $query->whereNull('cancelled_at');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function host(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /**
     * @return BelongsTo<Location, $this>
     */
    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function signedInBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'signed_in_by');
    }
}
