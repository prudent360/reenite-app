<?php

namespace Tests\Feature\Workspace;

use App\Enums\Role;
use App\Models\Booking;
use App\Models\Location;
use App\Models\Space;
use App\Models\SpaceType;
use App\Models\User;
use App\Support\Settings;
use App\Workspace\BookingService;
use App\Workspace\StudioPackages;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SpacePackageTest extends TestCase
{
    use RefreshDatabase;

    private Space $studio;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        // Monday 2 November 2026, 8:00am in Uyo. Open Mon to Sat, 9am to 8pm.
        $this->travelTo('2026-11-02 07:00:00');
        app(Settings::class)->set('workspace.booking_destination', BookingService::DESTINATION_INTERNAL);

        $type = SpaceType::factory()->create(['slug' => 'podcast-studio', 'booking_mode' => SpaceType::EXCLUSIVE]);
        $this->studio = Space::factory()->for(Location::factory())->for($type, 'type')->create([
            'name' => 'Podcast Studio', 'slug' => 'podcast-studio', 'capacity' => 4, 'min_duration_minutes' => 180, 'buffer_minutes' => 0,
        ]);
        $this->studio->rates()->create(['unit' => 'hour', 'price' => 700_000, 'is_active' => true]);
        StudioPackages::apply($this->studio);
    }

    private function package(string $name): int
    {
        return $this->studio->packages()->where('name', $name)->value('id');
    }

    /**
     * @return array<string, mixed>
     */
    private function booking(array $overrides = []): array
    {
        return $overrides + ['space' => 'podcast-studio', 'date' => '2026-11-03', 'start_time' => '10:00', 'rate_unit' => 'package', 'quantity' => 1, 'seats' => 2, 'package_id' => $this->package('Premium')];
    }

    public function test_the_studio_shows_its_packages_and_comparison_rows(): void
    {
        $this->getJson('/api/v1/workspace/spaces/podcast-studio')
            ->assertOk()
            ->assertJsonCount(4, 'data.packages')
            ->assertJsonPath('data.packages.0.name', 'Studio')
            ->assertJsonPath('data.packages.0.price', 500_000)
            ->assertJsonPath('data.packages.3.duration_label', '2 hours')
            ->assertJsonPath('data.packages.3.features.social_clips', '5')
            ->assertJsonPath('data.packages.3.features.thumbnail', true)
            ->assertJsonPath('data.package_features.0.label', 'Studio access');
    }

    public function test_booking_a_package_charges_its_price_for_its_length(): void
    {
        $customer = User::factory()->create();
        Sanctum::actingAs($customer);

        // Premium is two hours at ₦40,000; the space's 3-hour minimum is for hourly bookings only.
        $this->postJson('/api/v1/bookings/quote', $this->booking())
            ->assertOk()
            ->assertJsonPath('data.total', 4_000_000)
            ->assertJsonPath('data.lines.0.label', 'Podcast Studio · Premium package (2 hours)')
            ->assertJsonPath('data.ends_at', '2026-11-03T11:00:00+00:00');

        $reference = $this->postJson('/api/v1/bookings', $this->booking())
            ->assertCreated()
            ->assertJsonPath('data.package_name', 'Premium')
            ->assertJsonPath('data.rate_unit', 'package')
            ->json('data.reference');

        $booking = Booking::where('reference', $reference)->firstOrFail();
        $this->assertSame($this->package('Premium'), $booking->space_package_id);
        $this->assertSame(4_000_000, $booking->invoice->total);
    }

    public function test_a_space_with_packages_cannot_be_booked_by_the_hour(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->postJson('/api/v1/bookings/quote', $this->booking(['rate_unit' => 'hour', 'quantity' => 3, 'package_id' => null]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('package_id');
    }

    public function test_a_package_must_fit_inside_opening_hours(): void
    {
        Sanctum::actingAs(User::factory()->create());

        $this->postJson('/api/v1/bookings/quote', $this->booking(['start_time' => '19:00']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors('start_time');
    }

    public function test_staff_edit_packages_and_rows_together(): void
    {
        Sanctum::actingAs(User::factory()->staff()->create()->assignRole(Role::OperationsManager->value));
        $basic = $this->package('Basic');

        $this->putJson("/api/v1/admin/workspace/spaces/{$this->studio->id}/packages", [
            'features' => [['key' => 'microphones', 'label' => 'Microphones'], ['key' => 'guests', 'label' => 'Guests']],
            'packages' => [
                ['id' => $basic, 'name' => 'Basic', 'price' => 1_500_000, 'duration_minutes' => 60, 'features' => ['microphones' => true, 'guests' => ' 2 ', 'thumbnail' => true]],
                ['name' => 'Live', 'price' => 6_000_000, 'duration_minutes' => 180, 'features' => ['microphones' => true, 'guests' => '']],
            ],
        ])->assertOk()
            ->assertJsonCount(2, 'data.packages')
            ->assertJsonPath('data.packages.0.id', $basic)
            ->assertJsonPath('data.packages.0.price', 1_500_000)
            // Cells for rows that no longer exist are dropped, and blanks mean "not included".
            ->assertJsonPath('data.packages.0.features', ['microphones' => true, 'guests' => '2'])
            ->assertJsonPath('data.packages.1.features', ['microphones' => true])
            ->assertJsonPath('data.features.1.label', 'Guests');

        $this->assertSame(['Basic', 'Live'], $this->studio->packages()->pluck('name')->all());
    }

    public function test_a_space_with_packages_can_be_saved_without_rates(): void
    {
        Sanctum::actingAs(User::factory()->staff()->create()->assignRole(Role::OperationsManager->value));
        $payload = [
            'location_id' => $this->studio->location_id, 'space_type_id' => $this->studio->space_type_id, 'name' => 'Podcast Studio', 'capacity' => 4,
            'min_duration_minutes' => 60, 'buffer_minutes' => 0, 'min_notice_minutes' => 0, 'advance_booking_days' => 90, 'rates' => [],
        ];

        $this->putJson("/api/v1/admin/workspace/spaces/{$this->studio->id}", $payload)->assertOk();

        $this->studio->packages()->delete();
        $this->putJson("/api/v1/admin/workspace/spaces/{$this->studio->id}", $payload)->assertUnprocessable()->assertJsonValidationErrors('rates');
    }

    public function test_the_migration_sets_up_studios_without_packages(): void
    {
        $other = Space::factory()->for($this->studio->location)->for($this->studio->type, 'type')->create(['slug' => 'studio-two']);

        (require database_path('migrations/2026_12_05_190725_add_podcast_studio_packages.php'))->up();

        $this->assertSame(4, $other->packages()->count());
        // The first studio already had packages, so it wasn't given a second set.
        $this->assertSame(4, $this->studio->packages()->count());
    }
}
