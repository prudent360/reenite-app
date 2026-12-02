<?php

namespace App\Http\Controllers\Api\V1;

use App\Forms\FormAnswers;
use App\Forms\FormResponses;
use App\Http\Controllers\Controller;
use App\Http\Resources\FormResource;
use App\Models\Form;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

/**
 * Published form pages on the website. No account needed to fill one in.
 */
class FormController extends Controller
{
    public function show(string $slug): FormResource
    {
        return new FormResource($this->published($slug)->load('fields'));
    }

    /**
     * Saves the answers and returns the response's number and its WhatsApp summary, so the
     * person can also send it to us on WhatsApp.
     */
    public function submit(Request $request, FormResponses $responses, string $slug): JsonResponse
    {
        $form = $this->published($slug)->load('fields');
        $contact = Validator::make($request->all(), [
            'name' => ['required', 'string', 'max:150'],
            'phone' => ['required', 'string', 'regex:/^\+?[0-9\s()-]{7,20}$/'],
            'email' => ['nullable', 'email', 'max:255'],
            'answers' => ['nullable', 'array'],
            // Left empty by people; bots fill in every box.
            'website' => ['nullable', 'max:0'],
        ], [
            'name.required' => 'Please tell us your name.',
            'phone.required' => 'Please add a phone number so we can reach you.',
            'phone.regex' => 'Enter a valid phone number.',
            'website.max' => 'Something went wrong. Please try again.',
        ]);

        // Show every problem at once: the contact details and the answers.
        $answerErrors = [];
        try {
            FormAnswers::validate($form->snapshot(), is_array($request->input('answers')) ? $request->input('answers') : []);
        } catch (ValidationException $exception) {
            $answerErrors = $exception->errors();
        }
        if ($contact->fails() || $answerErrors !== []) {
            throw ValidationException::withMessages($contact->errors()->toArray() + $answerErrors);
        }
        $input = $contact->validated();

        $submission = $responses->submit($form, $input);

        return response()->json([
            'data' => [
                'reference' => $submission->reference,
                'summary' => $submission->summary(),
            ],
            'message' => 'Thank you. We have your answers.',
        ], Response::HTTP_CREATED);
    }

    private function published(string $slug): Form
    {
        return Form::where('slug', $slug)->where('is_published', true)->firstOrFail();
    }
}
