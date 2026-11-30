<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;
use Illuminate\Support\Str;

/**
 * A customer's rating (1 to 5) and comment about a space they booked or a service they ordered.
 * `reviewable` is what's reviewed (Space or Service); `source` is the Booking or Order it came from.
 */
#[Fillable(['user_id', 'reviewable_type', 'reviewable_id', 'source_type', 'source_id', 'rating', 'comment', 'is_published'])]
class Review extends Model
{
    /** Reviews can be left or changed for this long after the booking or order ends. */
    public const OPEN_DAYS = 60;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'rating' => 'integer',
            'is_published' => 'boolean',
            'replied_at' => 'datetime',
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
     * @return MorphTo<Model, $this>
     */
    public function reviewable(): MorphTo
    {
        return $this->morphTo();
    }

    /**
     * @return MorphTo<Model, $this>
     */
    public function source(): MorphTo
    {
        return $this->morphTo();
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopePublished(Builder $query): void
    {
        $query->where('is_published', true);
    }

    /**
     * How the reviewer appears publicly: first name and last initial, e.g. "Ada O."
     */
    public function publicName(): string
    {
        $parts = preg_split('/\s+/', trim((string) $this->user?->name)) ?: [];
        $first = $parts[0] ?? 'A customer';
        $last = count($parts) > 1 ? ' '.Str::upper(Str::substr((string) end($parts), 0, 1)).'.' : '';

        return $first.$last;
    }

    /**
     * Average and count of published reviews for a space or service.
     *
     * @return array{average: float|null, count: int}
     */
    public static function summaryFor(Model $reviewable): array
    {
        $row = self::query()->published()
            ->where('reviewable_type', $reviewable->getMorphClass())
            ->where('reviewable_id', $reviewable->getKey())
            ->selectRaw('AVG(rating) as average, COUNT(*) as total')
            ->first();

        $count = (int) ($row->total ?? 0);

        return ['average' => $count > 0 ? round((float) $row->average, 1) : null, 'count' => $count];
    }

    /**
     * The latest published reviews, in the shape public pages show.
     *
     * @return list<array<string, mixed>>
     */
    public static function latestFor(Model $reviewable, int $limit = 6): array
    {
        return self::query()->published()
            ->where('reviewable_type', $reviewable->getMorphClass())
            ->where('reviewable_id', $reviewable->getKey())
            ->with('user')
            ->latest()
            ->limit($limit)
            ->get()
            ->map(fn (self $review) => [
                'id' => $review->id,
                'name' => $review->publicName(),
                'rating' => $review->rating,
                'comment' => $review->comment,
                'reply' => $review->reply,
                'created_at' => $review->created_at?->toIso8601String(),
            ])->all();
    }
}
