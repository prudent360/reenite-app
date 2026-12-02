<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Form;
use App\Models\FormSubmission;
use App\Models\User;
use App\Notifications\StaffAlertNotification;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class FormPageTest extends TestCase
{
    use RefreshDatabase;

    private User $manager;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolesAndPermissionsSeeder::class);
        $this->manager = User::factory()->staff()->create()->assignRole(Role::OperationsManager->value);
    }

    /**
     * A small brief built the way staff would: a section, a pick-one, a pick-any, a schedule.
     */
    private function buildForm(array $attributes = []): Form
    {
        $this->actingAs($this->manager);
        $id = $this->postJson('/api/v1/admin/forms', $attributes + ['title' => 'Event brief', 'is_published' => true])
            ->assertCreated()
            ->json('data.id');

        $this->putJson("/api/v1/admin/forms/{$id}/fields", ['fields' => [
            ['key' => 'basics', 'label' => 'Event basics', 'type' => 'section'],
            ['key' => 'event_type', 'label' => 'What type of event is this?', 'type' => 'choice', 'options' => ['Wedding', 'Conference'], 'is_required' => true],
            ['key' => 'shots', 'label' => 'Any must-have shots?', 'type' => 'choices', 'options' => ['Candid moments', 'Group portraits', 'Décor']],
            ['key' => 'schedule', 'label' => 'Each day', 'type' => 'schedule', 'rows' => 4],
        ]])->assertOk()->assertJsonPath('data.fields.3.rows', 4);

        auth()->forgetGuards();

        return Form::findOrFail($id);
    }

    public function test_anyone_can_fill_in_a_published_form_and_staff_are_told(): void
    {
        Notification::fake();
        $form = $this->buildForm();

        $this->getJson('/api/v1/forms/event-brief')
            ->assertOk()
            ->assertJsonPath('data.title', 'Event brief')
            ->assertJsonCount(4, 'data.fields')
            ->assertJsonMissingPath('data.responses_count');

        $response = $this->postJson('/api/v1/forms/event-brief/responses', [
            'name' => 'Sarah & David',
            'phone' => '+234 801 234 5678',
            'answers' => [
                'event_type' => 'Wedding',
                'shots' => ['Décor', 'Candid moments'],
                'schedule' => [
                    ['date' => '2027-01-14', 'start' => '10:00', 'end' => '16:00', 'venue' => 'Landmark Centre', 'activity' => 'Traditional wedding'],
                    ['date' => null, 'start' => null, 'end' => null, 'venue' => '', 'activity' => ''],
                    ['venue' => 'Eko Hotel'],
                ],
                'not_a_question' => 'dropped',
            ],
        ])->assertCreated();

        $submission = FormSubmission::sole();
        $this->assertSame(['Candid moments', 'Décor'], $submission->answers['shots']);
        $this->assertCount(2, $submission->answers['schedule']);
        $this->assertSame(3, $submission->answers['schedule'][1]['day']);
        $this->assertArrayNotHasKey('not_a_question', $submission->answers);
        $this->assertStringStartsWith('FR-', $submission->reference);

        $summary = $response->json('data.summary');
        $this->assertStringContainsString('*EVENT BRIEF*', $summary);
        $this->assertStringContainsString('*01. EVENT BASICS*', $summary);
        $this->assertStringContainsString('• *Any must-have shots?* Candid moments, Décor', $summary);
        $this->assertStringContainsString('Day 1: Thu 14 Jan 2027 (10:00am to 4:00pm)', $summary);

        Notification::assertSentTo($this->manager, StaffAlertNotification::class);
    }

    public function test_answers_are_checked_against_the_questions(): void
    {
        $form = $this->buildForm();

        $this->postJson('/api/v1/forms/event-brief/responses', [
            'name' => '',
            'phone' => 'call me',
            'answers' => ['shots' => ['Fireworks'], 'schedule' => [[], [], [], [], ['venue' => 'Too many days']]],
        ])->assertUnprocessable()->assertJsonValidationErrors(['name', 'phone', 'answers.event_type', 'answers.shots.0', 'answers.schedule']);

        $this->postJson('/api/v1/forms/event-brief/responses', ['name' => 'Bot', 'phone' => '08012345678', 'website' => 'spam.example', 'answers' => ['event_type' => 'Wedding']])
            ->assertUnprocessable()->assertJsonValidationErrors(['website']);

        $this->assertSame(0, $form->submissions()->count());
    }

    public function test_unpublished_forms_are_hidden(): void
    {
        $this->buildForm(['is_published' => false]);

        $this->getJson('/api/v1/forms/event-brief')->assertNotFound();
        $this->postJson('/api/v1/forms/event-brief/responses', ['name' => 'A', 'phone' => '08012345678'])->assertNotFound();
    }

    public function test_staff_read_responses_which_keep_the_questions_they_answered(): void
    {
        Notification::fake();
        $form = $this->buildForm();
        $this->postJson('/api/v1/forms/event-brief/responses', ['name' => 'Chinedu', 'phone' => '08012345678', 'answers' => ['event_type' => 'Conference']])->assertCreated();
        $submission = FormSubmission::sole();

        $this->actingAs($this->manager);
        $this->getJson('/api/v1/admin/forms')->assertOk()->assertJsonFragment(['slug' => 'event-brief', 'responses_count' => 1, 'unread_count' => 1]);

        // Renaming a question later doesn't change what this person was asked.
        $this->putJson("/api/v1/admin/forms/{$form->id}/fields", ['fields' => [
            ['key' => 'event_type', 'label' => 'Kind of event', 'type' => 'choice', 'options' => ['Wedding', 'Conference']],
        ]])->assertOk();

        $this->getJson("/api/v1/admin/forms/{$form->id}/responses")->assertOk()->assertJsonPath('data.0.name', 'Chinedu')->assertJsonPath('data.0.is_read', false);
        $this->getJson("/api/v1/admin/forms/{$form->id}/responses/{$submission->id}")
            ->assertOk()
            ->assertJsonPath('data.fields.1.label', 'What type of event is this?')
            ->assertJsonPath('data.answers.event_type', 'Conference');
        $this->assertNotNull($submission->fresh()->read_at);

        $this->get("/api/v1/admin/forms/{$form->id}/responses/export")->assertOk()->assertDownload();

        // Another form's response can't be opened through this one.
        $other = Form::create(['title' => 'Other', 'slug' => 'other']);
        $this->getJson("/api/v1/admin/forms/{$other->id}/responses/{$submission->id}")->assertNotFound();
    }

    public function test_only_content_staff_manage_forms(): void
    {
        $frontDesk = User::factory()->staff()->create()->assignRole(Role::FrontDesk->value);

        $this->actingAs($frontDesk)->getJson('/api/v1/admin/forms')->assertForbidden();
    }

    public function test_the_event_coverage_questionnaire_is_ready_to_use(): void
    {
        $this->getJson('/api/v1/forms/event-coverage')
            ->assertOk()
            ->assertJsonPath('data.title', '4-Day Event Coverage Questionnaire')
            ->assertJsonPath('data.fields.3.type', 'schedule')
            ->assertJsonPath('data.fields.3.rows', 4);
    }
}
