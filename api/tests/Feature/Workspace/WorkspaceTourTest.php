<?php

namespace Tests\Feature\Workspace;

use App\Enums\Role;
use App\Models\Location;
use App\Models\Space;
use App\Models\SpaceSeat;
use App\Models\SpaceType;
use App\Models\User;
use App\Workspace\TourVideo;
use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WorkspaceTourTest extends TestCase
{
    use RefreshDatabase;

    private User $manager;

    private Location $location;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed(RolesAndPermissionsSeeder::class);
        $this->manager = User::factory()->staff()->create()->assignRole(Role::OperationsManager->value);
        $this->location = Location::factory()->create();
    }

    private function hotDesk(array $attributes = []): Space
    {
        $space = Space::factory()->for($this->location)->for(SpaceType::factory()->create(['booking_mode' => SpaceType::SHARED]), 'type')
            ->create($attributes + ['name' => 'Hot Desk', 'slug' => 'hot-desk', 'capacity' => 22]);
        $space->rates()->create(['unit' => 'hour', 'price' => 120_000, 'is_active' => true]);

        return $space;
    }

    /**
     * @return array<string, mixed>
     */
    private function payload(Space $space, array $overrides = []): array
    {
        return $overrides + [
            'location_id' => $space->location_id,
            'space_type_id' => $space->space_type_id,
            'name' => $space->name,
            'capacity' => $space->capacity,
            'min_duration_minutes' => 60,
            'buffer_minutes' => 0,
            'min_notice_minutes' => 0,
            'advance_booking_days' => 90,
            'rates' => [['unit' => 'hour', 'price' => 120_000]],
        ];
    }

    public function test_video_links_become_players(): void
    {
        $this->assertSame(['provider' => 'youtube', 'url' => 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&modestbranding=1&playsinline=1'], TourVideo::parse('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10'));
        $this->assertSame('youtube', TourVideo::parse('https://youtu.be/dQw4w9WgXcQ')['provider']);
        $this->assertSame('youtube', TourVideo::parse('https://youtube.com/shorts/dQw4w9WgXcQ')['provider']);
        $this->assertSame(['provider' => 'vimeo', 'url' => 'https://player.vimeo.com/video/76979871?h=abc123'], TourVideo::parse('https://vimeo.com/76979871/abc123'));
        $this->assertSame(['provider' => 'file', 'url' => 'https://cdn.example.com/tour.mp4'], TourVideo::parse('https://cdn.example.com/tour.mp4'));

        $this->assertNull(TourVideo::parse('http://www.youtube.com/watch?v=dQw4w9WgXcQ'));
        $this->assertNull(TourVideo::parse('https://example.com/tour'));
        $this->assertNull(TourVideo::parse('javascript:alert(1)'));
        $this->assertNull(TourVideo::parse(null));
    }

    public function test_staff_add_a_tour_video_and_feature_it_on_the_homepage(): void
    {
        $desk = $this->hotDesk();
        $room = $this->hotDesk(['name' => 'Studio', 'slug' => 'studio']);

        $this->actingAs($this->manager)->putJson("/api/v1/admin/workspace/spaces/{$desk->id}", $this->payload($desk, ['tour_video_url' => 'https://example.com/tour']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('tour_video_url');

        $this->actingAs($this->manager)->putJson("/api/v1/admin/workspace/spaces/{$desk->id}", $this->payload($desk, ['tour_video_url' => ' https://youtu.be/dQw4w9WgXcQ ', 'feature_tour_on_home' => true]))
            ->assertOk()
            ->assertJsonPath('data.tour_video_url', 'https://youtu.be/dQw4w9WgXcQ')
            ->assertJsonPath('data.tour_video.provider', 'youtube')
            ->assertJsonPath('data.featured_on_home', true);

        // Featuring another space moves the homepage tour there.
        $this->actingAs($this->manager)->putJson("/api/v1/admin/workspace/spaces/{$room->id}", $this->payload($room, ['feature_tour_on_home' => true]))->assertOk();
        $this->assertFalse($this->actingAs($this->manager)->getJson("/api/v1/admin/workspace/spaces/{$desk->id}")->json('data.featured_on_home'));

        $this->getJson('/api/v1/workspace/tour')->assertOk()->assertJsonPath('data.space.slug', 'studio');

        $this->actingAs($this->manager)->putJson("/api/v1/admin/workspace/spaces/{$room->id}", $this->payload($room, ['feature_tour_on_home' => false]))->assertOk();
        $this->getJson('/api/v1/workspace/tour')->assertOk()->assertJsonPath('data', null);
    }

    public function test_staff_choose_a_room_drawing_and_the_tour_reports_it(): void
    {
        $office = $this->hotDesk(['name' => 'Private Office', 'slug' => 'private-office']);

        $this->actingAs($this->manager)->putJson("/api/v1/admin/workspace/spaces/{$office->id}", $this->payload($office, ['layout' => 'castle']))
            ->assertUnprocessable()->assertJsonValidationErrors('layout');
        $this->actingAs($this->manager)->putJson("/api/v1/admin/workspace/spaces/{$office->id}", $this->payload($office, ['layout' => 'private_office']))
            ->assertOk()->assertJsonPath('data.layout', 'private_office');

        $this->getJson('/api/v1/workspace/tour?space=private-office')->assertOk()->assertJsonPath('data.space.layout', 'private_office');
    }

    public function test_the_public_tour_shows_the_video_and_the_seats_right_now(): void
    {
        $desk = $this->hotDesk(['tour_video_url' => 'https://vimeo.com/76979871']);
        SpaceSeat::factory()->for($desk)->create(['label' => 'A01', 'zone' => 'Zone A', 'sort_order' => 1]);
        SpaceSeat::factory()->for($desk)->create(['label' => 'A02', 'zone' => 'Zone A', 'sort_order' => 2]);

        $this->getJson('/api/v1/workspace/tour?space=hot-desk')
            ->assertOk()
            ->assertJsonPath('data.space.name', 'Hot Desk')
            ->assertJsonPath('data.video.provider', 'vimeo')
            ->assertJsonCount(2, 'data.seats')
            ->assertJsonPath('data.seats.0.label', 'A01')
            ->assertJsonPath('data.free', 2);

        $this->getJson('/api/v1/workspace/tour?space=missing')->assertNotFound();
    }
}
