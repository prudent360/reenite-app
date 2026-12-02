<?php

namespace App\Models;

use Database\Factories\ScholarshipProgrammeFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\Storage;

/**
 * A scholarship people apply for on the website, such as "Tech Scholarship 2027". Its questions
 * are in ScholarshipFormField; applications in ScholarshipApplication.
 */
#[Fillable([
    'title', 'slug', 'summary', 'description', 'benefits', 'eligibility', 'faqs', 'tracks', 'places',
    'opens_at', 'closes_at', 'starts_on', 'is_published', 'sort_order',
])]
class ScholarshipProgramme extends Model
{
    /** @use HasFactory<ScholarshipProgrammeFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'benefits' => 'array',
            'eligibility' => 'array',
            'faqs' => 'array',
            'tracks' => 'array',
            'places' => 'integer',
            'opens_at' => 'datetime',
            'closes_at' => 'datetime',
            'starts_on' => 'date',
            'is_published' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    /**
     * Taking applications now: published, opened, and the deadline hasn't passed.
     */
    public function isOpen(): bool
    {
        return $this->is_published
            && ($this->opens_at === null || $this->opens_at->isPast())
            && ($this->closes_at === null || $this->closes_at->isFuture());
    }

    /** "open", "upcoming" (published, not open yet) or "closed". Drafts are "draft". */
    public function phase(): string
    {
        return match (true) {
            ! $this->is_published => 'draft',
            $this->isOpen() => 'open',
            $this->opens_at?->isFuture() => 'upcoming',
            default => 'closed',
        };
    }

    public function coverUrl(): ?string
    {
        return $this->cover_path ? Storage::disk('public')->url($this->cover_path) : null;
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopePublished(Builder $query): void
    {
        $query->where('is_published', true);
    }

    /**
     * @param  Builder<self>  $query
     */
    public function scopeOrdered(Builder $query): void
    {
        $query->orderBy('sort_order')->orderByDesc('closes_at')->orderBy('id');
    }

    /**
     * @return HasMany<ScholarshipFormField, $this>
     */
    public function formFields(): HasMany
    {
        return $this->hasMany(ScholarshipFormField::class)->orderBy('sort_order')->orderBy('id');
    }

    /**
     * @return HasMany<ScholarshipApplication, $this>
     */
    public function applications(): HasMany
    {
        return $this->hasMany(ScholarshipApplication::class);
    }
}
