<?php

namespace Tests\Feature\Workspace;

use App\Enums\Role;
use App\Models\Book;
use App\Models\BookLoan;
use App\Models\User;
use App\Notifications\StaffAlertNotification;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class LibraryTest extends TestCase
{
    use RefreshDatabase;

    private User $frontDesk;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        $this->frontDesk = User::factory()->staff()->create()->assignRole(Role::FrontDesk->value);
    }

    public function test_customers_request_a_book_and_the_front_desk_hands_it_over_and_takes_it_back(): void
    {
        Notification::fake();
        $book = Book::factory()->create(['title' => 'Sell Like Crazy', 'copies' => 1]);
        $customer = User::factory()->create();

        $this->getJson('/api/v1/library')->assertOk()->assertJsonPath('data.0.available', 1)->assertJsonPath('categories.0.key', 'business');

        $id = $this->actingAs($customer)->postJson("/api/v1/library/books/{$book->id}/request")->assertCreated()->json('data.id');
        Notification::assertSentTo($this->frontDesk, StaffAlertNotification::class);

        // The only copy is set aside, so nobody else can take it.
        $this->actingAs(User::factory()->create())->postJson("/api/v1/library/books/{$book->id}/request")
            ->assertUnprocessable()->assertJsonPath('message', 'All copies are out at the moment. Please check back soon.');
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/library')->assertJsonPath('data.0.available', 0);

        $this->actingAs($this->frontDesk)->getJson('/api/v1/admin/library/loans')->assertOk()->assertJsonPath('counts.requested', 1);
        $this->actingAs($this->frontDesk)->postJson("/api/v1/admin/library/loans/{$id}/collect")->assertOk();
        $this->assertSame(now()->addDays(BookLoan::LOAN_DAYS)->toDateString(), BookLoan::find($id)->due_on->toDateString());

        $this->travel(15)->days();
        $this->actingAs($this->frontDesk)->getJson('/api/v1/admin/library/loans?status=overdue')->assertJsonCount(1, 'data');
        $this->actingAs($customer)->getJson('/api/v1/library/loans')->assertJsonPath('data.0.overdue', true);

        $this->actingAs($this->frontDesk)->postJson("/api/v1/admin/library/loans/{$id}/return")->assertOk();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/library')->assertJsonPath('data.0.available', 1);
    }

    public function test_limits_on_requests_and_cancelling(): void
    {
        Notification::fake();
        [$first, $second, $third] = Book::factory()->count(3)->create(['copies' => 3]);
        $customer = User::factory()->create();

        $loan = $this->actingAs($customer)->postJson("/api/v1/library/books/{$first->id}/request")->assertCreated()->json('data.id');
        $this->actingAs($customer)->postJson("/api/v1/library/books/{$first->id}/request")->assertUnprocessable();
        $this->actingAs($customer)->postJson("/api/v1/library/books/{$second->id}/request")->assertCreated();
        $this->actingAs($customer)->postJson("/api/v1/library/books/{$third->id}/request")->assertUnprocessable();

        $this->actingAs(User::factory()->create())->postJson("/api/v1/library/loans/{$loan}/cancel")->assertNotFound();
        $this->actingAs($customer)->postJson("/api/v1/library/loans/{$loan}/cancel")->assertOk();
        $this->actingAs($customer)->postJson("/api/v1/library/books/{$third->id}/request")->assertCreated();
    }

    public function test_workspace_managers_manage_books_and_front_desk_cannot(): void
    {
        Storage::fake('public');
        $manager = User::factory()->staff()->create()->assignRole(Role::OperationsManager->value);

        $this->actingAs($this->frontDesk)->postJson('/api/v1/admin/library/books', ['title' => 'X', 'author' => 'Y', 'category' => 'tech', 'copies' => 1])->assertForbidden();

        $id = $this->actingAs($manager)->postJson('/api/v1/admin/library/books', ['title' => 'The Intelligent Investor', 'author' => 'Benjamin Graham', 'category' => 'business', 'copies' => 2])
            ->assertCreated()->json('data.id');
        $this->actingAs($manager)->post("/api/v1/admin/library/books/{$id}/cover", ['cover' => UploadedFile::fake()->image('cover.jpg')], ['Accept' => 'application/json'])
            ->assertOk()->assertJsonPath('data.cover_url', fn (?string $url) => $url !== null);

        // A book that has been borrowed is hidden rather than deleted.
        BookLoan::create(['book_id' => $id, 'user_id' => User::factory()->create()->id, 'status' => BookLoan::RETURNED]);
        $this->actingAs($manager)->deleteJson("/api/v1/admin/library/books/{$id}")->assertOk();
        $this->assertFalse(Book::find($id)->is_active);
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/library')->assertJsonCount(0, 'data');
    }
}
