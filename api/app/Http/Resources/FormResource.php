<?php

namespace App\Http\Resources;

use App\Models\Form;
use App\Models\FormField;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin Form
 */
class FormResource extends JsonResource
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
            'eyebrow' => $this->eyebrow,
            'intro' => $this->intro,
            'success_message' => $this->success_message,
            'whatsapp_number' => $this->whatsapp_number,
            'is_published' => $this->is_published,
            'fields' => $this->whenLoaded('fields', fn () => $this->fields->map(fn (FormField $field) => ['id' => $field->id] + $field->toSnapshot())->values()),
            // Admin only (the counts are loaded there).
            'responses_count' => $this->whenCounted('submissions'),
            'unread_count' => $this->when(array_key_exists('unread_count', $this->getAttributes()), fn () => (int) $this->unread_count),
            'last_response_at' => $this->when(array_key_exists('submissions_max_created_at', $this->getAttributes()), fn () => $this->submissions_max_created_at ? now()->parse($this->submissions_max_created_at)->toIso8601String() : null),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
