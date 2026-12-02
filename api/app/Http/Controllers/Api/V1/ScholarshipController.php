<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\ScholarshipApplicationResource;
use App\Http\Resources\ScholarshipProgrammeResource;
use App\Models\ScholarshipApplication;
use App\Models\ScholarshipApplicationFile;
use App\Models\ScholarshipProgramme;
use App\Models\User;
use App\Support\ScholarshipApplications;
use App\Uploads\UploadLimit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Scholarships on the website, and applying for them. Anyone can read about a programme;
 * applying needs a signed-in customer account.
 */
class ScholarshipController extends Controller
{
    public const FILE_RULES = ['required', 'file', 'mimes:jpg,jpeg,png,webp,pdf,doc,docx', 'max:'.UploadLimit::KILOBYTES];

    public function __construct(private ScholarshipApplications $applications) {}

    public function index(): AnonymousResourceCollection
    {
        return ScholarshipProgrammeResource::collection(ScholarshipProgramme::published()->ordered()->get());
    }

    public function show(string $slug): ScholarshipProgrammeResource
    {
        return new ScholarshipProgrammeResource($this->findProgramme($slug)->load('formFields'));
    }

    /**
     * The signed-in applicant's applications, newest first.
     */
    public function mine(Request $request): AnonymousResourceCollection
    {
        $applications = ScholarshipApplication::where('user_id', $request->user()->id)
            ->with('programme')
            ->latest('id')
            ->get();

        return ScholarshipApplicationResource::collection($applications);
    }

    /**
     * The applicant's application for this programme, or null if they haven't started one.
     */
    public function application(Request $request, string $slug): JsonResponse
    {
        $application = $this->findProgramme($slug)->applications()->where('user_id', $request->user()->id)->first();

        return response()->json(['data' => $application ? new ScholarshipApplicationResource($this->loadForView($application)) : null]);
    }

    /**
     * Saves the answers so far. Starts the draft the first time.
     */
    public function save(Request $request, string $slug): ScholarshipApplicationResource
    {
        $validated = $request->validate($this->answerRules());
        $application = $this->applications->draftFor($this->findProgramme($slug), $this->applicant($request));
        $this->applications->saveDraft($application, $validated['answers'] ?? [], $validated['track'] ?? null);

        return new ScholarshipApplicationResource($this->loadForView($application));
    }

    public function submit(Request $request, string $slug): ScholarshipApplicationResource
    {
        $validated = $request->validate($this->answerRules());
        $application = $this->applications->draftFor($this->findProgramme($slug), $this->applicant($request));
        $this->applications->submit($application, $validated['answers'] ?? [], $validated['track'] ?? null);

        return (new ScholarshipApplicationResource($this->loadForView($application)))->additional(['message' => 'Application submitted. Good luck!']);
    }

    public function upload(Request $request, string $slug): ScholarshipApplicationResource
    {
        $validated = $request->validate([
            'file' => self::FILE_RULES,
            'field_key' => ['required', 'string', 'max:60'],
        ], ['file.mimes' => 'Upload a PDF, Word document or image (JPG, PNG, WebP).', 'file.max' => UploadLimit::message()]);

        $application = $this->applications->draftFor($this->findProgramme($slug), $this->applicant($request));
        $this->applications->attachFile($application, $validated['field_key'], $request->file('file'));

        return new ScholarshipApplicationResource($this->loadForView($application));
    }

    public function removeFile(Request $request, string $slug, ScholarshipApplicationFile $file): ScholarshipApplicationResource
    {
        $application = $this->ownApplication($request, $slug);
        $this->applications->removeFile($application, $file);

        return new ScholarshipApplicationResource($this->loadForView($application));
    }

    public function download(Request $request, string $slug, ScholarshipApplicationFile $file): StreamedResponse
    {
        $application = $this->ownApplication($request, $slug);
        abort_unless($file->scholarship_application_id === $application->id && Storage::disk('local')->exists($file->path), 404);

        return Storage::disk('local')->download($file->path, $file->original_name);
    }

    /**
     * @return array<string, mixed>
     */
    private function answerRules(): array
    {
        return [
            'answers' => ['nullable', 'array'],
            'track' => ['nullable', 'string', 'max:120'],
        ];
    }

    private function applicant(Request $request): User
    {
        $user = $request->user();
        abort_if($user->isStaff(), 403, 'Staff accounts cannot apply. Please use a customer account.');

        return $user;
    }

    private function ownApplication(Request $request, string $slug): ScholarshipApplication
    {
        return $this->findProgramme($slug)->applications()->where('user_id', $request->user()->id)->firstOrFail();
    }

    private function findProgramme(string $slug): ScholarshipProgramme
    {
        return ScholarshipProgramme::published()->where('slug', $slug)->firstOrFail();
    }

    private function loadForView(ScholarshipApplication $application): ScholarshipApplication
    {
        return $application->load(['programme.formFields', 'files', 'events']);
    }
}
