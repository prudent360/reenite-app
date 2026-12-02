<?php

namespace Tests\Feature;

use App\Enums\EmailTemplateKey;
use App\Enums\Role;
use App\Enums\ScholarshipStatus;
use App\Models\ScholarshipApplication;
use App\Models\ScholarshipProgramme;
use App\Models\User;
use App\Notifications\ScholarshipNotification;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ScholarshipTest extends TestCase
{
    use RefreshDatabase;

    private User $manager;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolesAndPermissionsSeeder::class);
        Notification::fake();
        Storage::fake('local');
        $this->manager = User::factory()->staff()->create()->assignRole(Role::OperationsManager->value);
    }

    /**
     * An open programme with tracks and a form: a heading, a short essay (50 words max), a choice,
     * a required declaration, an optional phone and a required CV upload.
     */
    private function programme(array $attributes = []): ScholarshipProgramme
    {
        $programme = ScholarshipProgramme::factory()->create($attributes + ['slug' => 'tech-2027', 'tracks' => ['Frontend', 'Data']]);
        $programme->formFields()->createMany([
            ['key' => 'about_you', 'label' => 'About you', 'type' => 'section', 'is_required' => false, 'sort_order' => 0],
            ['key' => 'motivation', 'label' => 'Why do you want this scholarship?', 'type' => 'textarea', 'is_required' => true, 'max_words' => 50, 'sort_order' => 1],
            ['key' => 'level', 'label' => 'Your level', 'type' => 'radio', 'options' => ['Beginner', 'Intermediate'], 'is_required' => true, 'sort_order' => 2],
            ['key' => 'in_uyo', 'label' => 'I can attend in person in Uyo', 'type' => 'checkbox', 'is_required' => true, 'sort_order' => 3],
            ['key' => 'whatsapp', 'label' => 'WhatsApp number', 'type' => 'phone', 'is_required' => false, 'sort_order' => 4],
            ['key' => 'cv', 'label' => 'CV', 'type' => 'file', 'is_required' => true, 'sort_order' => 5],
        ]);

        return $programme;
    }

    /**
     * @return array<string, mixed>
     */
    private function answers(array $overrides = []): array
    {
        return ['track' => 'Frontend', 'answers' => $overrides + ['motivation' => 'I want to build software for businesses in Uyo.', 'level' => 'Beginner', 'in_uyo' => true, 'whatsapp' => null]];
    }

    private function signIn(User $user): static
    {
        Sanctum::actingAs($user);

        return $this;
    }

    public function test_staff_set_up_a_programme_and_its_form(): void
    {
        $finance = User::factory()->staff()->create()->assignRole(Role::Finance->value);
        $this->actingAs($finance)->getJson('/api/v1/admin/scholarships')->assertForbidden();

        $id = $this->actingAs($this->manager)->postJson('/api/v1/admin/scholarships', [
            'title' => 'Tech Scholarship 2027',
            'summary' => 'Twelve weeks of free training.',
            'benefits' => ['Free tuition', ' ', 'A desk at Reenite'],
            'tracks' => ['Frontend', 'Data'],
            'faqs' => [['question' => 'Is it free?', 'answer' => 'Yes.']],
            'opens_at' => now()->toIso8601String(),
            'closes_at' => now()->addMonth()->toIso8601String(),
            'is_published' => true,
        ])->assertCreated()
            ->assertJsonPath('data.slug', 'tech-scholarship-2027')
            ->assertJsonPath('data.benefits', ['Free tuition', 'A desk at Reenite'])
            ->assertJsonPath('data.phase', 'open')
            ->json('data.id');

        $this->actingAs($this->manager)->putJson("/api/v1/admin/scholarships/{$id}/fields", ['fields' => [
            ['key' => 'step_one', 'label' => 'About you', 'type' => 'section', 'is_required' => true],
            ['key' => 'motivation', 'label' => 'Why?', 'type' => 'textarea', 'max_words' => 300],
            ['key' => 'level', 'label' => 'Level', 'type' => 'select', 'options' => ['Only one']],
        ]])->assertUnprocessable()->assertJsonValidationErrors('fields.2.options');

        $fields = $this->actingAs($this->manager)->putJson("/api/v1/admin/scholarships/{$id}/fields", ['fields' => [
            ['key' => 'step_one', 'label' => 'About you', 'type' => 'section', 'is_required' => true],
            ['key' => 'motivation', 'label' => 'Why?', 'type' => 'textarea', 'max_words' => 300],
            ['key' => 'cv', 'label' => 'CV', 'type' => 'file', 'max_words' => 10],
        ]])->assertOk()->json('data.form_fields');

        $this->assertFalse($fields[0]['is_required'], 'Headings are never required.');
        $this->assertSame(300, $fields[1]['max_words']);
        $this->assertNull($fields[2]['max_words'], 'Word limits only apply to text answers.');

        // Reordering keeps the same questions without tripping over their keys.
        $this->actingAs($this->manager)->putJson("/api/v1/admin/scholarships/{$id}/fields", ['fields' => [
            ['id' => $fields[2]['id'], 'key' => 'motivation', 'label' => 'CV', 'type' => 'file'],
            ['id' => $fields[1]['id'], 'key' => 'cv', 'label' => 'Why?', 'type' => 'textarea'],
        ]])->assertOk()->assertJsonPath('data.form_fields.0.key', 'motivation')->assertJsonCount(2, 'data.form_fields');
    }

    public function test_the_public_sees_published_programmes_only(): void
    {
        $this->programme();
        ScholarshipProgramme::factory()->unpublished()->create(['slug' => 'secret']);

        $this->getJson('/api/v1/scholarships')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.slug', 'tech-2027');
        $this->getJson('/api/v1/scholarships/tech-2027')->assertOk()->assertJsonCount(6, 'data.form_fields')->assertJsonPath('data.is_open', true);
        $this->getJson('/api/v1/scholarships/secret')->assertNotFound();
    }

    public function test_applying_needs_a_customer_account(): void
    {
        $this->programme();

        $this->putJson('/api/v1/my-scholarships/tech-2027', $this->answers())->assertUnauthorized();
        $this->signIn($this->manager)->putJson('/api/v1/my-scholarships/tech-2027', $this->answers())->assertForbidden();
    }

    public function test_an_applicant_saves_a_draft_uploads_and_submits(): void
    {
        $this->programme();
        $applicant = User::factory()->create();
        $this->signIn($applicant);

        $this->getJson('/api/v1/my-scholarships/tech-2027')->assertOk()->assertJsonPath('data', null);

        // A draft can be partial, but answers must still be the right kind.
        $this->putJson('/api/v1/my-scholarships/tech-2027', ['answers' => ['level' => 'Expert']])->assertUnprocessable()->assertJsonValidationErrors('answers.level');
        $this->putJson('/api/v1/my-scholarships/tech-2027', ['answers' => ['motivation' => 'Half written']])
            ->assertOk()
            ->assertJsonPath('data.status', 'draft')
            ->assertJsonPath('data.answers.motivation', 'Half written');

        // Submitting checks everything: track, required answers, word limits and the CV.
        $this->postJson('/api/v1/my-scholarships/tech-2027/submit', ['answers' => ['motivation' => 'Hi']])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('track');
        $this->postJson('/api/v1/my-scholarships/tech-2027/submit', $this->answers(['motivation' => str_repeat('word ', 51), 'in_uyo' => false]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['answers.in_uyo']);
        $this->postJson('/api/v1/my-scholarships/tech-2027/submit', $this->answers(['motivation' => str_repeat('word ', 51)]))
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['answers.motivation' => ['Keep this to 50 words or fewer (you have 51).']]);
        $this->postJson('/api/v1/my-scholarships/tech-2027/submit', $this->answers())
            ->assertUnprocessable()
            ->assertJsonPath('errors', ['answers.cv' => ['Upload a file to answer this question.']]);

        $this->post('/api/v1/my-scholarships/tech-2027/files', ['field_key' => 'motivation', 'file' => UploadedFile::fake()->create('cv.pdf', 100, 'application/pdf')], ['Accept' => 'application/json'])
            ->assertUnprocessable();
        $this->post('/api/v1/my-scholarships/tech-2027/files', ['field_key' => 'cv', 'file' => UploadedFile::fake()->create('cv.pdf', 100, 'application/pdf')], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.files.0.original_name', 'cv.pdf');

        $this->postJson('/api/v1/my-scholarships/tech-2027/submit', $this->answers())
            ->assertOk()
            ->assertJsonPath('data.status', 'submitted')
            ->assertJsonPath('data.track', 'Frontend');

        $application = ScholarshipApplication::sole();
        $this->assertMatchesRegularExpression('/^SCH-\d{4}-\d{6}$/', $application->reference);
        $this->assertCount(6, $application->form_snapshot);
        Notification::assertSentTo($applicant, ScholarshipNotification::class, fn (ScholarshipNotification $notification) => $notification->key === EmailTemplateKey::ScholarshipSubmitted
            && str_contains(implode(' ', $notification->toMail($applicant)->introLines), $application->reference));

        // Locked once submitted.
        $this->putJson('/api/v1/my-scholarships/tech-2027', $this->answers())->assertStatus(422);
        $this->getJson('/api/v1/my-scholarships')->assertOk()->assertJsonPath('data.0.programme.slug', 'tech-2027');
    }

    public function test_applications_close_at_the_deadline(): void
    {
        $this->programme(['opens_at' => now()->subMonth(), 'closes_at' => now()->subMinute()]);

        $this->signIn(User::factory()->create())
            ->putJson('/api/v1/my-scholarships/tech-2027', $this->answers())
            ->assertStatus(422)
            ->assertJsonPath('message', 'Applications for this scholarship are closed.');
    }

    public function test_staff_review_applications_and_applicants_are_told(): void
    {
        $programme = $this->programme();
        $first = ScholarshipApplication::factory()->submitted()->for($programme, 'programme')->create(['track' => 'Frontend']);
        $second = ScholarshipApplication::factory()->submitted()->for($programme, 'programme')->create(['track' => 'Data']);
        ScholarshipApplication::factory()->for($programme, 'programme')->create();

        $this->actingAs($this->manager)->getJson("/api/v1/admin/scholarships/{$programme->id}/applications")->assertOk()->assertJsonCount(2, 'data');
        $this->actingAs($this->manager)->getJson("/api/v1/admin/scholarships/{$programme->id}/applications?status=draft")->assertOk()->assertJsonCount(1, 'data');
        $this->actingAs($this->manager)->getJson("/api/v1/admin/scholarships/{$programme->id}/applications?track=Data")->assertOk()->assertJsonPath('data.0.id', $second->id);

        $this->actingAs($this->manager)->putJson("/api/v1/admin/scholarships/applications/{$first->id}/status", ['status' => 'interview', 'message' => 'Come in on Monday at 10am.'])
            ->assertOk()
            ->assertJsonPath('data.status', 'interview');
        Notification::assertSentTo($first->user, ScholarshipNotification::class, fn (ScholarshipNotification $notification) => $notification->key === EmailTemplateKey::ScholarshipStatusChanged
            && str_contains(implode(' ', $notification->toMail($first->user)->introLines), 'Come in on Monday at 10am.'));

        $this->actingAs($this->manager)->postJson("/api/v1/admin/scholarships/applications/{$first->id}/notes", ['body' => 'Strong portfolio.'])->assertOk();

        $this->actingAs($this->manager)->postJson("/api/v1/admin/scholarships/{$programme->id}/applications/status", ['ids' => [$first->id, $second->id], 'status' => 'accepted', 'notify' => false])
            ->assertOk()
            ->assertJsonPath('moved', 2);
        $this->assertSame(ScholarshipStatus::Accepted, $second->fresh()->status);
        Notification::assertNotSentTo($second->user, ScholarshipNotification::class);

        // The applicant sees the interview message but never the staff note.
        $events = $this->signIn($first->user)->getJson('/api/v1/my-scholarships/tech-2027')->assertOk()->json('data.events');
        $this->assertContains('Come in on Monday at 10am.', array_column($events, 'body'));
        $this->assertNotContains('Strong portfolio.', array_column($events, 'body'));
    }

    public function test_the_export_lists_answers_safely(): void
    {
        $programme = $this->programme();
        ScholarshipApplication::factory()->submitted()->for($programme, 'programme')->create([
            'track' => 'Data',
            'answers' => ['motivation' => '=HYPERLINK("x")', 'level' => 'Beginner', 'in_uyo' => true],
        ]);

        $csv = $this->actingAs($this->manager)->get("/api/v1/admin/scholarships/{$programme->id}/applications/export")->assertOk()->streamedContent();

        $header = explode("\n", $csv)[0];
        $this->assertStringStartsWith('Reference,Name,Email,Phone,Track,Status,Submitted,"Why do you want this scholarship?"', $header);
        $this->assertStringNotContainsString('About you', $header, 'Headings are not columns.');
        $this->assertStringContainsString("'=HYPERLINK", $csv);
        $this->assertStringContainsString(',Yes,', $csv);
    }

    public function test_drafts_get_one_reminder_before_the_deadline(): void
    {
        $programme = $this->programme(['closes_at' => now()->addDay()]);
        $draft = ScholarshipApplication::factory()->for($programme, 'programme')->create();
        ScholarshipApplication::factory()->submitted()->for($programme, 'programme')->create();
        ScholarshipApplication::factory()->for($this->programme(['slug' => 'later', 'closes_at' => now()->addWeek()]), 'programme')->create();

        $this->artisan('scholarships:remind-drafts')->expectsOutput('1 draft reminders sent.')->assertSuccessful();
        $this->artisan('scholarships:remind-drafts')->expectsOutput('0 draft reminders sent.')->assertSuccessful();

        Notification::assertSentToTimes($draft->user, ScholarshipNotification::class, 1);
    }

    public function test_a_programme_with_applications_can_only_be_unpublished(): void
    {
        $programme = $this->programme();
        ScholarshipApplication::factory()->submitted()->for($programme, 'programme')->create();
        $empty = ScholarshipProgramme::factory()->create();
        ScholarshipApplication::factory()->for($empty, 'programme')->create();

        $this->actingAs($this->manager)->deleteJson("/api/v1/admin/scholarships/{$programme->id}")->assertStatus(422);
        $this->actingAs($this->manager)->deleteJson("/api/v1/admin/scholarships/{$empty->id}")->assertNoContent();
        $this->assertSame(1, ScholarshipApplication::count());
    }
}
