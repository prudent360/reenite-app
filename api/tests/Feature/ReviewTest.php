<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Enums\OrderStatus;
use App\Enums\Role;
use App\Models\Booking;
use App\Models\Order;
use App\Models\Space;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ReviewTest extends TestCase
{
    use RefreshDatabase;

    private User $customer;

    private Booking $booking;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        $this->customer = User::factory()->create(['name' => 'Ada Obi']);
        $space = Space::factory()->create(['slug' => 'podcast-studio']);
        $this->booking = Booking::factory()->for($this->customer)->for($space)->create([
            'status' => BookingStatus::Completed,
            'starts_at' => now()->subHours(3),
            'ends_at' => now()->subHour(),
        ]);
    }

    public function test_customers_review_a_finished_booking_and_it_shows_on_the_space_page(): void
    {
        $this->actingAs($this->customer)->getJson('/api/v1/reviews/prompts')
            ->assertOk()
            ->assertJsonPath('data.0.reference', $this->booking->reference)
            ->assertJsonPath('data.0.review', null);

        $this->actingAs($this->customer)->postJson('/api/v1/reviews', ['kind' => 'booking', 'reference' => $this->booking->reference, 'rating' => 4, 'comment' => 'Great sound.'])
            ->assertCreated();
        $this->actingAs($this->customer)->postJson('/api/v1/reviews', ['kind' => 'booking', 'reference' => $this->booking->reference, 'rating' => 5, 'comment' => 'Great sound.'])
            ->assertOk()
            ->assertJsonPath('message', 'Your review is updated.');

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/workspace/spaces/podcast-studio')
            ->assertOk()
            ->assertJsonPath('reviews.summary.average', 5)
            ->assertJsonPath('reviews.summary.count', 1)
            ->assertJsonPath('reviews.latest.0.name', 'Ada O.')
            ->assertJsonMissing(['email' => $this->customer->email]);
    }

    public function test_only_your_own_finished_bookings_and_completed_orders_can_be_reviewed(): void
    {
        $upcoming = Booking::factory()->for($this->customer)->create();
        $this->actingAs($this->customer)->postJson('/api/v1/reviews', ['kind' => 'booking', 'reference' => $upcoming->reference, 'rating' => 5])->assertUnprocessable();

        $stranger = User::factory()->create();
        $this->actingAs($stranger)->postJson('/api/v1/reviews', ['kind' => 'booking', 'reference' => $this->booking->reference, 'rating' => 1])->assertNotFound();

        $order = Order::factory()->for($this->customer)->create(['status' => OrderStatus::Completed, 'completed_at' => now()->subDay()]);
        $this->actingAs($this->customer)->postJson('/api/v1/reviews', ['kind' => 'order', 'reference' => $order->reference, 'rating' => 3])->assertCreated();

        $this->travel(61)->days();
        $this->actingAs($this->customer)->postJson('/api/v1/reviews', ['kind' => 'booking', 'reference' => $this->booking->reference, 'rating' => 5])->assertUnprocessable();
    }

    public function test_staff_hide_reviews_and_reply_publicly(): void
    {
        $id = $this->actingAs($this->customer)->postJson('/api/v1/reviews', ['kind' => 'booking', 'reference' => $this->booking->reference, 'rating' => 2, 'comment' => 'Too cold.'])->json('data.id');
        $staff = User::factory()->staff()->create()->assignRole(Role::OperationsManager->value);
        $frontDesk = User::factory()->staff()->create()->assignRole(Role::FrontDesk->value);

        $this->actingAs($frontDesk)->getJson('/api/v1/admin/reviews')->assertForbidden();
        $this->actingAs($staff)->getJson('/api/v1/admin/reviews?rating=2')->assertOk()->assertJsonPath('data.0.about.kind', 'space')->assertJsonPath('meta.average', 2);
        $this->actingAs($staff)->putJson("/api/v1/admin/reviews/{$id}", ['reply' => 'Sorry! We have fixed the air conditioning.'])->assertOk();
        $this->actingAs($staff)->putJson("/api/v1/admin/reviews/{$id}", ['is_published' => false])->assertOk();

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/workspace/spaces/podcast-studio')->assertJsonPath('reviews.summary.count', 0);
        $this->actingAs($this->customer)->getJson('/api/v1/reviews/prompts')->assertJsonPath('data.0.review.reply', 'Sorry! We have fixed the air conditioning.');
    }
}
