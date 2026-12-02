<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\FormPageRequest;
use App\Http\Requests\Admin\SyncFormFieldsRequest;
use App\Http\Resources\FormResource;
use App\Models\Form;
use App\Models\FormField;
use App\Support\Slug;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;

/**
 * Staff build form pages: the page's wording, its questions, and whether it's live.
 */
class FormController extends Controller
{
    public function index(): AnonymousResourceCollection
    {
        return FormResource::collection(
            Form::query()
                ->withCount(['submissions', 'submissions as unread_count' => fn (Builder $query) => $query->whereNull('read_at')])
                ->withMax('submissions', 'created_at')
                ->latest('updated_at')
                ->get(),
        );
    }

    public function store(FormPageRequest $request): JsonResponse
    {
        $form = $this->save(new Form, $request);

        return (new FormResource($form->load('fields')))->response()->setStatusCode(Response::HTTP_CREATED);
    }

    public function show(Form $form): FormResource
    {
        return new FormResource($this->withCounts($form));
    }

    public function update(FormPageRequest $request, Form $form): FormResource
    {
        return new FormResource($this->withCounts($this->save($form, $request)));
    }

    /**
     * Deletes the page and every response to it.
     */
    public function destroy(Form $form): Response
    {
        $form->delete();

        return response()->noContent();
    }

    /**
     * Saves every section and question at once. Responses already sent keep the questions they answered.
     */
    public function fields(SyncFormFieldsRequest $request, Form $form): FormResource
    {
        $fields = $request->validated('fields');

        DB::transaction(function () use ($form, $fields) {
            $keep = collect($fields)->pluck('id')->filter()->all();
            $form->fields()->whereNotIn('id', $keep)->delete();
            // Keys must stay unique while questions swap places, so park the kept ones first.
            foreach ($form->fields()->get() as $existing) {
                $existing->update(['key' => '__'.$existing->id]);
            }

            foreach (array_values($fields) as $index => $field) {
                $type = $field['type'];
                $attributes = [
                    'key' => $field['key'],
                    'label' => trim($field['label']),
                    'type' => $type,
                    'options' => in_array($type, FormField::WITH_OPTIONS, true) ? array_values(array_filter(array_map('trim', $field['options'] ?? []), 'strlen')) : [],
                    'placeholder' => $field['placeholder'] ?? null,
                    'help_text' => $field['help_text'] ?? null,
                    'is_required' => $type !== FormField::SECTION && ($field['is_required'] ?? false),
                    'rows' => $type === 'schedule' ? ($field['rows'] ?? FormField::DEFAULT_ROWS) : null,
                    'sort_order' => $index,
                ];
                $existing = isset($field['id']) ? $form->fields()->whereKey($field['id'])->first() : null;
                $existing ? $existing->update($attributes) : $form->fields()->create($attributes);
            }
            $form->touch();
        });

        return (new FormResource($this->withCounts($form)))->additional(['message' => 'Form saved.']);
    }

    private function save(Form $form, FormPageRequest $request): Form
    {
        $data = $request->validated();
        $data['slug'] = Slug::unique(Form::class, $data['slug'] ?? $data['title'], $form->id);
        $data['whatsapp_number'] = filled($data['whatsapp_number'] ?? null) ? preg_replace('/\D/', '', $data['whatsapp_number']) : null;
        $data['is_published'] = $data['is_published'] ?? false;

        $form->fill($data)->save();

        return $form;
    }

    private function withCounts(Form $form): Form
    {
        return $form->load('fields')->loadCount(['submissions', 'submissions as unread_count' => fn (Builder $query) => $query->whereNull('read_at')]);
    }
}
