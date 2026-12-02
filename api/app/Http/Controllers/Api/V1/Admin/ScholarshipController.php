<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Enums\ScholarshipStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ScholarshipProgrammeRequest;
use App\Http\Requests\Admin\SyncScholarshipFieldsRequest;
use App\Http\Resources\ScholarshipProgrammeResource;
use App\Models\ScholarshipFormField;
use App\Models\ScholarshipProgramme;
use App\Support\Slug;
use App\Uploads\UploadLimit;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

/**
 * Staff set up scholarship programmes: the page people read, the dates, and the application form.
 */
class ScholarshipController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return ScholarshipProgrammeResource::collection(
            ScholarshipProgramme::ordered()->with('applications:id,scholarship_programme_id,status')->get(),
        );
    }

    public function store(ScholarshipProgrammeRequest $request): JsonResponse
    {
        $programme = $this->save(new ScholarshipProgramme, $request);

        return (new ScholarshipProgrammeResource($programme->load('formFields')))->response()->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(ScholarshipProgramme $programme): ScholarshipProgrammeResource
    {
        return new ScholarshipProgrammeResource($programme->load(['formFields', 'applications:id,scholarship_programme_id,status']));
    }

    public function update(ScholarshipProgrammeRequest $request, ScholarshipProgramme $programme): ScholarshipProgrammeResource
    {
        return new ScholarshipProgrammeResource($this->save($programme, $request)->load('formFields'));
    }

    /**
     * Only programmes nobody has submitted to can be deleted (unfinished drafts go with it).
     * Otherwise unpublish it, so the applications stay on record.
     */
    public function destroy(ScholarshipProgramme $programme): Response
    {
        abort_if(
            $programme->applications()->where('status', '!=', ScholarshipStatus::Draft->value)->exists(),
            422,
            'People have applied to this scholarship, so it can only be unpublished, not deleted.',
        );

        DB::transaction(function () use ($programme) {
            foreach ($programme->applications()->with('files')->get() as $application) {
                foreach ($application->files as $file) {
                    Storage::disk('local')->delete($file->path);
                }
            }
            $programme->delete();
        });
        if ($programme->cover_path) {
            Storage::disk('public')->delete($programme->cover_path);
        }

        return response()->noContent();
    }

    public function cover(Request $request, ScholarshipProgramme $programme): ScholarshipProgrammeResource
    {
        $request->validate(
            ['cover' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', UploadLimit::rule(), 'dimensions:min_width=800,min_height=400']],
            ['cover.max' => UploadLimit::message('The image'), 'cover.dimensions' => 'Use an image at least 800 pixels wide and 400 high.'],
        );

        $old = $programme->cover_path;
        $programme->forceFill(['cover_path' => $request->file('cover')->store('scholarships', 'public')])->save();
        if ($old) {
            Storage::disk('public')->delete($old);
        }

        return new ScholarshipProgrammeResource($programme->load('formFields'));
    }

    public function removeCover(ScholarshipProgramme $programme): ScholarshipProgrammeResource
    {
        if ($programme->cover_path) {
            Storage::disk('public')->delete($programme->cover_path);
            $programme->forceFill(['cover_path' => null])->save();
        }

        return new ScholarshipProgrammeResource($programme->load('formFields'));
    }

    /**
     * Saves the whole application form. Drafts follow the new form; submitted applications keep
     * the questions they answered.
     */
    public function fields(SyncScholarshipFieldsRequest $request, ScholarshipProgramme $programme): ScholarshipProgrammeResource
    {
        $fields = $request->validated('fields');

        DB::transaction(function () use ($programme, $fields) {
            $keep = collect($fields)->pluck('id')->filter()->all();
            $programme->formFields()->whereNotIn('id', $keep)->delete();
            // Keys must stay unique while questions swap places, so park the kept ones first.
            foreach ($programme->formFields()->get() as $existing) {
                $existing->update(['key' => '__'.$existing->id]);
            }

            foreach (array_values($fields) as $index => $field) {
                $attributes = [
                    'key' => $field['key'],
                    'label' => $field['label'],
                    'type' => $field['type'],
                    'options' => in_array($field['type'], ['select', 'radio'], true) ? array_values(array_filter($field['options'] ?? [])) : [],
                    'placeholder' => $field['placeholder'] ?? null,
                    'help_text' => $field['help_text'] ?? null,
                    'is_required' => $field['type'] !== ScholarshipFormField::SECTION && ($field['is_required'] ?? true),
                    'max_words' => in_array($field['type'], ScholarshipFormField::WORD_LIMITED, true) ? ($field['max_words'] ?? null) : null,
                    'sort_order' => $index,
                ];
                $existing = isset($field['id']) ? $programme->formFields()->whereKey($field['id'])->first() : null;
                $existing ? $existing->update($attributes) : $programme->formFields()->create($attributes);
            }
        });

        return (new ScholarshipProgrammeResource($programme->load('formFields')))->additional(['message' => 'Application form saved.']);
    }

    private function save(ScholarshipProgramme $programme, ScholarshipProgrammeRequest $request): ScholarshipProgramme
    {
        $data = $request->validated();
        $data['slug'] = Slug::unique(ScholarshipProgramme::class, $data['slug'] ?? $data['title'], $programme->id);
        foreach (['benefits', 'eligibility', 'tracks'] as $list) {
            $data[$list] = array_values(array_filter(array_map('trim', $data[$list] ?? []), 'strlen'));
        }
        $data['faqs'] = array_values($data['faqs'] ?? []);
        $data['sort_order'] = $data['sort_order'] ?? 0;

        $programme->fill($data)->save();

        return $programme;
    }
}
