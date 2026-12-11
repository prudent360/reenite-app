<?php

namespace App\Http\Resources;

use App\Models\Visitor;
use App\Support\FrontendLinks;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Visitor
 */
class VisitorResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $forStaff = $request->is('api/v1/admin/*');

        return [
            'id' => $this->id,
            'name' => $this->name,
            'phone' => $this->phone,
            'purpose' => $this->purpose,
            'visit_date' => $this->visit_date->toDateString(),
            'code' => $this->code,
            'status' => $this->status(),
            'arrived_at' => $this->arrived_at?->toIso8601String(),
            'left_at' => $this->left_at?->toIso8601String(),
            'location' => $this->whenLoaded('location', fn () => $this->location ? ['id' => $this->location->id, 'name' => $this->location->name] : null),
            // The member shares this link with their guest; staff don't need it.
            'pass_url' => $this->when(! $forStaff, fn () => FrontendLinks::visitorPass($this->token)),
            'host' => $this->when($forStaff && $this->relationLoaded('host'), fn () => [
                'id' => $this->host->id,
                'name' => $this->host->name,
                'phone' => $this->host->phone,
            ]),
            'signed_in_by' => $this->when($forStaff, fn () => $this->signedInBy?->name),
            'walk_in' => $this->created_by !== null,
        ];
    }
}
