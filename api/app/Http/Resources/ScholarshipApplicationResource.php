<?php

namespace App\Http\Resources;

use App\Models\ScholarshipApplication;
use App\Models\ScholarshipApplicationEvent;
use App\Models\ScholarshipApplicationFile;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * An application, for the applicant or for staff. Staff also see who applied and internal notes.
 *
 * @mixin ScholarshipApplication
 */
class ScholarshipApplicationResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $viewer = $request->user();
        $staff = $viewer instanceof User && $viewer->isStaff();

        return [
            'id' => $this->id,
            'reference' => $this->reference,
            'status' => $this->status->value,
            'status_label' => $this->status->label(),
            'track' => $this->track,
            'answers' => (object) ($this->answers ?? []),
            'fields' => $this->when($this->relationLoaded('programme'), fn () => $this->fields()),
            'files' => $this->whenLoaded('files', fn () => $this->files->map(fn (ScholarshipApplicationFile $file) => [
                'id' => $file->id,
                'field_key' => $file->field_key,
                'original_name' => $file->original_name,
                'size' => $file->size,
            ])->values()),
            'submitted_at' => $this->submitted_at?->toIso8601String(),
            'status_changed_at' => $this->status_changed_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'programme' => $this->whenLoaded('programme', fn () => [
                'id' => $this->programme->id,
                'title' => $this->programme->title,
                'slug' => $this->programme->slug,
                'phase' => $this->programme->phase(),
                'is_open' => $this->programme->isOpen(),
                'closes_at' => $this->programme->closes_at?->toIso8601String(),
                'tracks' => $this->programme->tracks ?? [],
            ]),
            'applicant' => $this->when($staff && $this->relationLoaded('user'), fn () => [
                'id' => $this->user->id,
                'name' => $this->user->name,
                'email' => $this->user->email,
                'phone' => $this->user->phone,
            ]),
            // Applicants see what happened and the messages they were sent; staff also see notes.
            'events' => $this->whenLoaded('events', fn () => $this->events
                ->filter(fn (ScholarshipApplicationEvent $event) => $staff || ! $event->is_internal)
                ->map(fn (ScholarshipApplicationEvent $event) => [
                    'id' => $event->id,
                    'type' => $event->type,
                    'status' => $event->status?->value,
                    'status_label' => $event->status?->label(),
                    'body' => $event->body,
                    'is_internal' => $event->is_internal,
                    'by' => $staff ? $event->user?->name : null,
                    'created_at' => $event->created_at?->toIso8601String(),
                ])->values()),
        ];
    }
}
