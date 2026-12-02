<?php

namespace App\Support;

use App\Enums\EmailTemplateKey;
use App\Enums\ScholarshipStatus;
use App\Models\ScholarshipApplication;
use App\Models\ScholarshipApplicationEvent;
use App\Models\ScholarshipApplicationFile;
use App\Models\ScholarshipFormField;
use App\Models\ScholarshipProgramme;
use App\Models\User;
use App\Notifications\ScholarshipNotification;
use App\Orders\IntakeAnswers;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Applying for a scholarship and reviewing applications.
 *
 * Applicants save a draft as often as they like (answers are checked for type, nothing is
 * required yet), upload files, then submit, when everything required must be there. Submitted
 * applications are locked and move through statuses set by staff, each one emailed to the applicant.
 */
class ScholarshipApplications
{
    /** Drafts get one reminder when the deadline is this close. */
    public const REMIND_HOURS_BEFORE = 48;

    /**
     * The applicant's application for a programme, started as a draft the first time.
     */
    public function draftFor(ScholarshipProgramme $programme, User $applicant): ScholarshipApplication
    {
        $existing = $programme->applications()->where('user_id', $applicant->id)->first();
        if ($existing) {
            return $existing;
        }
        $this->assertOpen($programme);

        return $programme->applications()->firstOrCreate(['user_id' => $applicant->id], ['status' => ScholarshipStatus::Draft]);
    }

    /**
     * @param  array<string, mixed>  $answers
     */
    public function saveDraft(ScholarshipApplication $application, array $answers, ?string $track): ScholarshipApplication
    {
        $this->assertEditable($application);
        $this->assertTrack($application->programme, $track, required: false);

        $fields = array_map(fn (array $field) => ['is_required' => false] + $field, $this->answerable($application->fields()));
        $clean = IntakeAnswers::validate($fields, $answers);

        $application->update(['answers' => $clean, 'track' => $track]);

        return $application;
    }

    public function attachFile(ScholarshipApplication $application, string $fieldKey, UploadedFile $file): ScholarshipApplicationFile
    {
        $this->assertEditable($application);
        $field = collect($application->fields())->first(fn (array $field) => $field['key'] === $fieldKey && $field['type'] === 'file');
        abort_unless($field, 422, 'That question takes no file.');

        $old = $application->files()->where('field_key', $fieldKey)->first();
        $record = DB::transaction(function () use ($application, $fieldKey, $file, $old) {
            $old?->delete();

            return $application->files()->create([
                'field_key' => $fieldKey,
                'path' => $file->storeAs("scholarships/{$application->id}", Str::random(24).'.'.$file->extension(), 'local'),
                'original_name' => Str::limit($file->getClientOriginalName(), 250, ''),
                'mime' => $file->getMimeType(),
                'size' => $file->getSize(),
            ]);
        });
        if ($old) {
            Storage::disk('local')->delete($old->path);
        }

        return $record;
    }

    public function removeFile(ScholarshipApplication $application, ScholarshipApplicationFile $file): void
    {
        $this->assertEditable($application);
        abort_unless($file->scholarship_application_id === $application->id, 404);

        $file->delete();
        Storage::disk('local')->delete($file->path);
    }

    /**
     * Checks everything required is answered (and within word limits), then locks the application.
     *
     * @param  array<string, mixed>  $answers  the latest answers, saved as part of submitting
     *
     * @throws ValidationException
     */
    public function submit(ScholarshipApplication $application, array $answers, ?string $track): ScholarshipApplication
    {
        $this->assertEditable($application);
        $programme = $application->programme;
        $this->assertTrack($programme, $track, required: true);

        $fields = $application->fields();
        $answerable = $this->answerable($fields);
        $clean = IntakeAnswers::validate($answerable, $answers);
        $this->assertWordLimits($answerable, $clean);

        $uploaded = $application->files()->pluck('field_key')->all();
        $missing = collect($fields)->filter(fn (array $field) => $field['type'] === 'file' && $field['is_required'] && ! in_array($field['key'], $uploaded, true));
        if ($missing->isNotEmpty()) {
            throw ValidationException::withMessages($missing->mapWithKeys(fn (array $field) => ["answers.{$field['key']}" => 'Upload a file to answer this question.'])->all());
        }

        DB::transaction(function () use ($application, $fields, $clean, $track) {
            $application->update([
                'answers' => $clean,
                'track' => $track,
                'form_snapshot' => $fields,
                'status' => ScholarshipStatus::Submitted,
                'submitted_at' => now(),
                'status_changed_at' => now(),
            ]);
            $application->forceFill(['reference' => sprintf('SCH-%s-%06d', now()->format('Y'), $application->id)])->save();
            $application->events()->create(['type' => ScholarshipApplicationEvent::SUBMITTED, 'status' => ScholarshipStatus::Submitted, 'body' => 'Application submitted.']);
        });

        $application->user->notify(new ScholarshipNotification(EmailTemplateKey::ScholarshipSubmitted, $application));

        return $application->refresh();
    }

    /**
     * Staff move a submitted application on. The applicant is emailed (and messaged, if they
     * opted in) with `message`, or the status's standard wording, unless `notify` is off.
     */
    public function changeStatus(ScholarshipApplication $application, ScholarshipStatus $status, User $staff, ?string $message = null, bool $notify = true): ScholarshipApplication
    {
        abort_if($application->isDraft(), 422, "This application hasn't been submitted yet.");
        abort_if($status === ScholarshipStatus::Draft, 422, 'Applications cannot go back to draft.');
        if ($application->status === $status) {
            return $application;
        }

        $message = filled($message) ? trim((string) $message) : $status->defaultMessage();
        $application->update(['status' => $status, 'status_changed_at' => now()]);
        $application->events()->create([
            'user_id' => $staff->id,
            'type' => ScholarshipApplicationEvent::STATUS,
            'status' => $status,
            'body' => $notify ? $message : null,
        ]);

        if ($notify) {
            $application->user->notify(new ScholarshipNotification(EmailTemplateKey::ScholarshipStatusChanged, $application, [
                'status' => $status->label(),
                'message' => $message,
            ]));
        }

        return $application;
    }

    public function addNote(ScholarshipApplication $application, User $staff, string $body): ScholarshipApplicationEvent
    {
        return $application->events()->create(['user_id' => $staff->id, 'type' => ScholarshipApplicationEvent::NOTE, 'body' => trim($body), 'is_internal' => true]);
    }

    /**
     * Nudges people with an unfinished draft when the deadline is near. Once per application.
     */
    public function remindDrafts(): int
    {
        $sent = 0;
        ScholarshipApplication::query()
            ->where('status', ScholarshipStatus::Draft->value)
            ->whereNull('reminded_at')
            ->whereHas('programme', fn ($query) => $query->where('is_published', true)
                ->whereBetween('closes_at', [now(), now()->addHours(self::REMIND_HOURS_BEFORE)]))
            ->with(['programme', 'user'])
            ->each(function (ScholarshipApplication $application) use (&$sent) {
                $application->forceFill(['reminded_at' => now()])->save();
                $application->user->notify(new ScholarshipNotification(EmailTemplateKey::ScholarshipDraftReminder, $application));
                $sent++;
            });

        return $sent;
    }

    private function assertOpen(ScholarshipProgramme $programme): void
    {
        abort_unless($programme->isOpen(), 422, $programme->phase() === 'upcoming'
            ? 'Applications for this scholarship have not opened yet.'
            : 'Applications for this scholarship are closed.');
    }

    private function assertEditable(ScholarshipApplication $application): void
    {
        abort_unless($application->isDraft(), 422, 'This application has been submitted and can no longer be changed.');
        $this->assertOpen($application->programme);
    }

    private function assertTrack(ScholarshipProgramme $programme, ?string $track, bool $required): void
    {
        $tracks = $programme->tracks ?? [];
        if ($tracks === []) {
            return;
        }
        if ($track === null || $track === '') {
            if ($required) {
                throw ValidationException::withMessages(['track' => 'Choose the track you are applying for.']);
            }

            return;
        }
        if (! in_array($track, $tracks, true)) {
            throw ValidationException::withMessages(['track' => 'Choose one of the tracks listed.']);
        }
    }

    /**
     * Questions that take a typed answer (not headings; files are uploaded separately).
     *
     * @param  list<array<string, mixed>>  $fields
     * @return list<array<string, mixed>>
     */
    private function answerable(array $fields): array
    {
        return array_values(array_filter($fields, fn (array $field) => $field['type'] !== ScholarshipFormField::SECTION));
    }

    /**
     * @param  list<array<string, mixed>>  $fields
     * @param  array<string, mixed>  $answers
     */
    private function assertWordLimits(array $fields, array $answers): void
    {
        $errors = [];
        foreach ($fields as $field) {
            $limit = $field['max_words'] ?? null;
            $answer = $answers[$field['key']] ?? null;
            if ($limit && is_string($answer) && self::wordCount($answer) > $limit) {
                $errors["answers.{$field['key']}"] = "Keep this to {$limit} words or fewer (you have ".self::wordCount($answer).').';
            }
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    public static function wordCount(string $text): int
    {
        $text = trim($text);

        return $text === '' ? 0 : count(preg_split('/\s+/u', $text) ?: []);
    }
}
