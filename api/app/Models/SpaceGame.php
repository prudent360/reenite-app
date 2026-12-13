<?php

namespace App\Models;

use Database\Factories\SpaceGameFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A game that can be played on a games space (e.g. EA FC 26 on the PS5). Customers choose one when
 * booking and pay its price per hour (in kobo) instead of the space's own hourly rate.
 */
#[Fillable(['space_id', 'name', 'description', 'price', 'sort_order', 'is_active'])]
class SpaceGame extends Model
{
    /** @use HasFactory<SpaceGameFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'price' => 'integer',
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
}
