<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Forms\FormSummary;
use App\Http\Controllers\Controller;
use App\Http\Resources\FormSubmissionResource;
use App\Models\Form;
use App\Models\FormSubmission;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Staff read the responses to a form.
 */
class FormSubmissionController extends Controller
{
    /**
     * Newest first, 25 a page, searchable by name, phone, email or reference.
     */
    public function index(Request $request, Form $form): JsonResponse
    {
        $search = trim((string) $request->query('search', ''));
        $page = $form->submissions()
            ->when($search !== '', fn ($query) => $query->where(fn ($inner) => $inner
                ->where('name', 'like', "%{$search}%")
                ->orWhere('phone', 'like', "%{$search}%")
                ->orWhere('email', 'like', "%{$search}%")
                ->orWhere('reference', 'like', "%{$search}%")))
            ->latest()
            ->latest('id')
            ->paginate(25);

        return response()->json([
            'data' => $page->getCollection()->map(fn (FormSubmission $submission) => [
                'id' => $submission->id,
                'reference' => $submission->reference,
                'name' => $submission->name,
                'phone' => $submission->phone,
                'email' => $submission->email,
                'is_read' => $submission->read_at !== null,
                'created_at' => $submission->created_at?->toIso8601String(),
            ])->values(),
            'meta' => ['current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'total' => $page->total()],
        ]);
    }

    /**
     * Opening a response marks it read.
     */
    public function show(Form $form, FormSubmission $submission): FormSubmissionResource
    {
        if ($submission->read_at === null) {
            $submission->forceFill(['read_at' => now()])->save();
        }

        return new FormSubmissionResource($submission->setRelation('form', $form));
    }

    public function destroy(Form $form, FormSubmission $submission): Response
    {
        $submission->delete();

        return response()->noContent();
    }

    /**
     * Every response as a spreadsheet: one row per response, one column per question on the form now.
     */
    public function export(Form $form): StreamedResponse
    {
        $questions = $form->fields()->where('type', '!=', 'section')->get(['key', 'label', 'type']);
        $filename = Str::slug($form->title).'-responses-'.now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($form, $questions) {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['Reference', 'Sent', 'Name', 'Phone', 'Email', ...$questions->pluck('label')->all()]);
            $form->submissions()->oldest()->each(function (FormSubmission $submission) use ($out, $questions) {
                $answers = $submission->answers ?? [];
                fputcsv($out, [
                    $submission->reference,
                    $submission->created_at?->timezone('Africa/Lagos')->format('Y-m-d H:i'),
                    $submission->name,
                    $submission->phone,
                    $submission->email,
                    ...$questions->map(fn ($field) => str_replace("\n", '; ', trim((string) FormSummary::answer($field->only(['type']), $answers[$field->key] ?? null))))->all(),
                ]);
            });
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv']);
    }
}
