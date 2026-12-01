<?php

namespace App\Models;

use Database\Factories\BookFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A title in the workspace library. `copies` is how many the library owns; the rest of a copy's
 * life (requested, out, back) is in BookLoan.
 */
#[Fillable(['title', 'author', 'category', 'description', 'copies', 'is_active', 'sort_order'])]
class Book extends Model
{
    /** @use HasFactory<BookFactory> */
    use HasFactory;

    public const CATEGORIES = [
        'productivity' => 'Productivity',
        'business' => 'Business',
        'tech' => 'Tech',
        'personal-growth' => 'Personal growth',
        'other' => 'Other',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['copies' => 'integer', 'is_active' => 'boolean', 'sort_order' => 'integer'];
    }

    /**
     * @return HasMany<BookLoan, $this>
     */
    public function loans(): HasMany
    {
        return $this->hasMany(BookLoan::class);
    }

    /**
     * Requested or out: copies that aren't on the shelf.
     *
     * @return HasMany<BookLoan, $this>
     */
    public function activeLoans(): HasMany
    {
        return $this->loans()->whereIn('status', BookLoan::ACTIVE);
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeActive(Builder $query): void
    {
        $query->where('is_active', true);
    }

    /**
     * Copies on the shelf. Needs `active_loans_count` loaded (withCount) or counts them.
     */
    public function available(): int
    {
        $out = $this->active_loans_count ?? $this->activeLoans()->count();

        return max(0, $this->copies - (int) $out);
    }
}
