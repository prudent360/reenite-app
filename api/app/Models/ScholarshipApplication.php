<?php

namespace App\Models;

use App\Enums\ScholarshipStatus;
use Database\Factories\ScholarshipApplicationFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Someone's application to a scholarship: a draft they can come back to, then submitted and
 * reviewed by staff. One per person per programme. `form_snapshot` keeps the questions as they
 * were when it was submitted, so later edits to the form never change what they answered.
 */
#[Fillable(['scholarship_programme_id', 'user_id', 'status', 'track', 'answers', 'form_snapshot', 'submitted_at', 'status_changed_at', 'reminded_at'])]
class ScholarshipApplication extends Model
{
    /** @use HasFactory<ScholarshipApplicationFactory> */
    use HasFactory;

    /**
     * @var array<string, mixed>
     */
    protected $attributes = [
        'status' => 'draft',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'status' => ScholarshipStatus::class,
            'answers' => 'array',
            'form_snapshot' => 'array',
            'submitted_at' => 'datetime',
            'status_changed_at' => 'datetime',
            'reminded_at' => 'datetime',
        ];
    }

    public function isDraft(): bool
    {
        return $this->status === ScholarshipStatus::Draft;
    }

    /**
     * The questions this application answers: frozen once submitted, the live form while a draft.
     *
     * @return list<array<string, mixed>>
     */
    public function fields(): array
    {
        if (! $this->isDraft() && $this->form_snapshot !== null) {
            return $this->form_snapshot;
        }

        return $this->programme->formFields->map(fn (ScholarshipFormField $field) => $field->toSnapshot())->values()->all();
    }

    /**
     * @return BelongsTo<ScholarshipProgramme, $this>
     */
    public function programme(): BelongsTo
    {
        return $this->belongsTo(ScholarshipProgramme::class, 'scholarship_programme_id');
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    /**
     * @return HasMany<ScholarshipApplicationFile, $this>
     */
    public function files(): HasMany
    {
        return $this->hasMany(ScholarshipApplicationFile::class);
    }

    /**
     * @return HasMany<ScholarshipApplicationEvent, $this>
     */
    public function events(): HasMany
    {
        return $this->hasMany(ScholarshipApplicationEvent::class)->latest('id');
    }
}
