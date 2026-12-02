<?php

namespace App\Forms;

use App\Enums\EmailTemplateKey;
use App\Models\Form;
use App\Models\FormSubmission;
use App\Notifications\StaffAlertNotification;
use App\Support\FrontendLinks;
use App\Support\StaffAlerts;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Saving someone's answers to a form and telling the team.
 */
class FormResponses
{
    /**
     * @param  array{name: string, phone: string, email?: string|null, answers?: array<string, mixed>|null}  $input
     *
     * @throws ValidationException
     */
    public function submit(Form $form, array $input): FormSubmission
    {
        $snapshot = $form->snapshot();
        $answers = FormAnswers::validate($snapshot, $input['answers'] ?? []);

        $submission = DB::transaction(function () use ($form, $input, $snapshot, $answers) {
            $submission = $form->submissions()->create([
                'name' => trim($input['name']),
                'phone' => trim($input['phone']),
                'email' => filled($input['email'] ?? null) ? trim((string) $input['email']) : null,
                'answers' => $answers,
                'form_snapshot' => $snapshot,
            ]);
            $submission->forceFill(['reference' => sprintf('FR-%s-%05d', now()->format('y'), $submission->id)])->save();

            return $submission;
        });

        StaffAlerts::send(StaffAlerts::recipients('content.manage'), new StaffAlertNotification(
            EmailTemplateKey::StaffFormResponse,
            [
                'form_title' => $form->title,
                'customer_name' => $submission->name,
                'customer_phone' => $submission->phone,
                'reference' => (string) $submission->reference,
            ],
            FrontendLinks::adminFormResponse($form->id, $submission->id),
        ));

        return $submission->setRelation('form', $form);
    }
}
