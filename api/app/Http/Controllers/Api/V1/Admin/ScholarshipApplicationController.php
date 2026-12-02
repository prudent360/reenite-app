<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\ScholarshipStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\ScholarshipApplicationResource;
use App\Models\ScholarshipApplication;
use App\Models\ScholarshipApplicationFile;
use App\Models\ScholarshipProgramme;
use App\Support\ScholarshipApplications;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Reviewing a programme's applications: the board, one application, status changes (one or many
 * at a time), staff notes and the CSV export.
 */
class ScholarshipApplicationController extends Controller
{
    public function __construct(private ScholarshipApplications $applications) {}

    /**
     * Submitted applications by default; `status=draft` lists unfinished ones.
     */
    public function index(Request $request, ScholarshipProgramme $programme): AnonymousResourceCollection
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in(ScholarshipStatus::values())],
            'track' => ['nullable', 'string', 'max:120'],
            'search' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $applications = $this->filtered($programme, $filters)
            ->with('user')
            ->orderByRaw('submitted_at is null')
            ->orderByDesc('submitted_at')
            ->orderByDesc('id')
            ->paginate($filters['per_page'] ?? 25);

        return ScholarshipApplicationResource::collection($applications);
    }

    public function show(ScholarshipApplication $application): ScholarshipApplicationResource
    {
        return new ScholarshipApplicationResource($this->loadForView($application));
    }

    public function status(Request $request, ScholarshipApplication $application): ScholarshipApplicationResource
    {
        $validated = $this->validateStatus($request);
        $this->applications->changeStatus($application, ScholarshipStatus::from($validated['status']), $request->user(), $validated['message'] ?? null, $validated['notify'] ?? true);

        return (new ScholarshipApplicationResource($this->loadForView($application)))->additional(['message' => 'Status updated.']);
    }

    /**
     * Moves several applications at once, e.g. shortlisting the top ten.
     */
    public function bulkStatus(Request $request, ScholarshipProgramme $programme): JsonResponse
    {
        $validated = $this->validateStatus($request) + $request->validate([
            'ids' => ['required', 'array', 'min:1', 'max:500'],
            'ids.*' => ['integer'],
        ]);

        $status = ScholarshipStatus::from($validated['status']);
        $moved = 0;
        DB::transaction(function () use ($programme, $validated, $status, $request, &$moved) {
            $programme->applications()->whereIn('id', $validated['ids'])->where('status', '!=', ScholarshipStatus::Draft->value)->with(['user', 'programme'])
                ->each(function (ScholarshipApplication $application) use ($status, $validated, $request, &$moved) {
                    if ($application->status !== $status) {
                        $this->applications->changeStatus($application, $status, $request->user(), $validated['message'] ?? null, $validated['notify'] ?? true);
                        $moved++;
                    }
                });
        });

        return response()->json(['message' => $moved === 1 ? '1 application moved to '.$status->label().'.' : "{$moved} applications moved to {$status->label()}.", 'moved' => $moved]);
    }

    public function note(Request $request, ScholarshipApplication $application): ScholarshipApplicationResource
    {
        $validated = $request->validate(['body' => ['required', 'string', 'max:5000']], ['body.required' => 'Write a note first.']);
        $this->applications->addNote($application, $request->user(), $validated['body']);

        return (new ScholarshipApplicationResource($this->loadForView($application)))->additional(['message' => 'Note added.']);
    }

    public function download(ScholarshipApplication $application, ScholarshipApplicationFile $file): StreamedResponse
    {
        abort_unless($file->scholarship_application_id === $application->id && Storage::disk('local')->exists($file->path), 404);

        return Storage::disk('local')->download($file->path, $file->original_name);
    }

    /**
     * Every submitted application with its answers, one row each, for sponsors or records.
     * Uses the same filters as the board.
     */
    public function export(Request $request, ScholarshipProgramme $programme): StreamedResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::in(ScholarshipStatus::values())],
            'track' => ['nullable', 'string', 'max:120'],
            'search' => ['nullable', 'string', 'max:100'],
        ]);
        $questions = $programme->formFields()->where('type', '!=', 'section')->get(['key', 'label', 'type']);
        $filename = $programme->slug.'-applications-'.now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($programme, $filters, $questions) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Reference', 'Name', 'Email', 'Phone', 'Track', 'Status', 'Submitted', ...$questions->pluck('label')->all()]);

            $this->filtered($programme, $filters)->with(['user', 'files'])->orderBy('submitted_at')->orderBy('id')
                ->chunk(200, function ($chunk) use ($out, $questions) {
                    foreach ($chunk as $application) {
                        $answers = $application->answers ?? [];
                        $files = $application->files->keyBy('field_key');
                        fputcsv($out, [
                            $application->reference,
                            $application->user->name,
                            $application->user->email,
                            $application->user->phone,
                            $application->track,
                            $application->status->label(),
                            $application->submitted_at?->timezone((string) config('app.display_timezone'))->format('Y-m-d H:i'),
                            ...$questions->map(fn ($question) => self::csvValue($question->type === 'file' ? $files->get($question->key)?->original_name : ($answers[$question->key] ?? null)))->all(),
                        ]);
                    }
                });
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv; charset=UTF-8']);
    }

    /**
     * Spreadsheet-safe text: yes/no for ticks, and no leading characters a spreadsheet would run as a formula.
     */
    private static function csvValue(mixed $value): string
    {
        $text = match (true) {
            is_bool($value) => $value ? 'Yes' : 'No',
            is_array($value) => json_encode($value) ?: '',
            default => (string) $value,
        };

        return preg_match('/^[=+\-@\t\r]/', $text) === 1 ? "'".$text : $text;
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return HasMany<ScholarshipApplication, ScholarshipProgramme>
     */
    private function filtered(ScholarshipProgramme $programme, array $filters)
    {
        return $programme->applications()
            ->when(
                $filters['status'] ?? null,
                fn ($query, $status) => $query->where('status', $status),
                fn ($query) => $query->where('status', '!=', ScholarshipStatus::Draft->value),
            )
            ->when($filters['track'] ?? null, fn ($query, $track) => $query->where('track', $track))
            ->when($filters['search'] ?? null, fn ($query, $search) => $query->where(fn ($inner) => $inner
                ->where('reference', 'like', "%{$search}%")
                ->orWhereHas('user', fn ($user) => $user->where('name', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%"))));
    }

    /**
     * @return array{status: string, message?: string|null, notify?: bool}
     */
    private function validateStatus(Request $request): array
    {
        return $request->validate([
            'status' => ['required', Rule::in(array_map(fn (ScholarshipStatus $status) => $status->value, ScholarshipStatus::reviewStatuses()))],
            'message' => ['nullable', 'string', 'max:2000'],
            'notify' => ['boolean'],
        ]);
    }

    private function loadForView(ScholarshipApplication $application): ScholarshipApplication
    {
        return $application->load(['programme', 'user', 'files', 'events.user']);
    }
}
