<?php

namespace App\Http\Resources;

use App\Models\SpaceGame;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin SpaceGame
 */
class SpaceGameResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'description' => $this->description,
            // Per hour, in kobo.
            'price' => $this->price,
            'is_active' => $this->is_active,
        ];
    }
}
