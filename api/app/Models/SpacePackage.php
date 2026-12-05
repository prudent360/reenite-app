<?php

namespace App\Models;

use Database\Factories\SpacePackageFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A fixed-price session a space is booked by, e.g. the podcast studio's "Basic: 1 hour with mics
 * and camera". `features` maps the space's comparison rows (by key) to true or a short text such as "5";
 * rows it leaves out aren't included. Price is in kobo.
 */
#[Fillable(['space_id', 'name', 'description', 'price', 'duration_minutes', 'features', 'sort_order', 'is_active'])]
class SpacePackage extends Model
{
    /** @use HasFactory<SpacePackageFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'price' => 'integer',
            'duration_minutes' => 'integer',
            'features' => 'array',
            'sort_order' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    /**
     * @return BelongsTo<Space, $this>
     */
    public function space(): BelongsTo
    {
        return $this->belongsTo(Space::class);
    }

    /**
     * "1 hour", "2 hours", "90 minutes".
     */
    public function durationLabel(): string
    {
        return $this->duration_minutes % 60 === 0
            ? ($this->duration_minutes / 60).' '.str('hour')->plural($this->duration_minutes / 60)
            : $this->duration_minutes.' minutes';
    }
}
