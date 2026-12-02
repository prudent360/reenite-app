<?php

namespace App\Http\Resources;

use App\Models\FormSubmission;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin FormSubmission
 */
class FormSubmissionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'reference' => $this->reference,
            'name' => $this->name,
            'phone' => $this->phone,
            'email' => $this->email,
            'is_read' => $this->read_at !== null,
            'created_at' => $this->created_at?->toIso8601String(),
            'answers' => $this->answers ?? [],
            'fields' => $this->form_snapshot ?? [],
            'summary' => $this->when($this->relationLoaded('form'), fn () => $this->summary()),
        ];
    }
}
