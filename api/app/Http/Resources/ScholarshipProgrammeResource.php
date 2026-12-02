<?php

namespace App\Http\Resources;

use App\Enums\ScholarshipStatus;
use App\Models\ScholarshipFormField;
use App\Models\ScholarshipProgramme;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin ScholarshipProgramme
 */
class ScholarshipProgrammeResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'slug' => $this->slug,
            'summary' => $this->summary,
            'description' => $this->description,
            'benefits' => $this->benefits ?? [],
            'eligibility' => $this->eligibility ?? [],
            'faqs' => $this->faqs ?? [],
            'tracks' => $this->tracks ?? [],
            'places' => $this->places,
            'cover_url' => $this->coverUrl(),
            'opens_at' => $this->opens_at?->toIso8601String(),
            'closes_at' => $this->closes_at?->toIso8601String(),
            'starts_on' => $this->starts_on?->toDateString(),
            'is_published' => $this->is_published,
            'is_open' => $this->isOpen(),
            'phase' => $this->phase(),
            'sort_order' => $this->sort_order,
            'form_fields' => $this->whenLoaded('formFields', fn () => $this->formFields->map(fn (ScholarshipFormField $field) => ['id' => $field->id] + $field->toSnapshot())->values()),
            // Admin lists: how many applications are at each status (drafts included).
            'application_counts' => $this->when($this->relationLoaded('applications'), fn () => collect(ScholarshipStatus::cases())
                ->mapWithKeys(fn (ScholarshipStatus $status) => [$status->value => $this->applications->where('status', $status)->count()])),
        ];
    }
}
