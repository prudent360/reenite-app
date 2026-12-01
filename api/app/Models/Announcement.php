<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A message staff show to visitors and customers. `style` is a banner (the default, closable) or a
 * pop-up (shown once per person, for important notices). `placement` is where: the public website,
 * the customer dashboard, or both. It shows while switched on and between its dates.
 */
#[Fillable(['title', 'body', 'style', 'tone', 'placement', 'link_url', 'link_text', 'is_active', 'starts_at', 'ends_at', 'created_by'])]
class Announcement extends Model
{
    public const STYLES = ['banner', 'popup'];

    public const TONES = ['info', 'success', 'warning', 'danger'];

    public const PLACEMENTS = ['site', 'dashboard', 'both'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['is_active' => 'boolean', 'starts_at' => 'datetime', 'ends_at' => 'datetime'];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Switched on and within its dates right now.
     *
     * @param  Builder<self>  $query
     */
    public function scopeLive(Builder $query): void
    {
        $query->where('is_active', true)
            ->where(fn (Builder $start) => $start->whereNull('starts_at')->orWhere('starts_at', '<=', now()))
            ->where(fn (Builder $end) => $end->whereNull('ends_at')->orWhere('ends_at', '>', now()));
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeShownOn(Builder $query, string $where): void
    {
        $query->whereIn('placement', [$where, 'both']);
    }

    public function status(): string
    {
        return match (true) {
            ! $this->is_active => 'off',
            $this->starts_at?->isFuture() ?? false => 'scheduled',
            $this->ends_at?->isPast() ?? false => 'ended',
            default => 'live',
        };
    }
}
