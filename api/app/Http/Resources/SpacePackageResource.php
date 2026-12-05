<?php

namespace App\Http\Resources;

use App\Models\SpacePackage;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin SpacePackage
 */
class SpacePackageResource extends JsonResource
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
            'price' => $this->price,
            'duration_minutes' => $this->duration_minutes,
            'duration_label' => $this->durationLabel(),
            // An object even when empty, so the web app can read it by row key.
            'features' => (object) ($this->features ?? []),
            'is_active' => $this->is_active,
        ];
    }
}
