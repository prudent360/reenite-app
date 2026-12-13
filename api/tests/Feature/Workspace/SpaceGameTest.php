<?php

namespace Tests\Feature\Workspace;

use App\Enums\Role;
use App\Models\Booking;
use App\Models\CustomerPass;
use App\Models\Location;
use App\Models\Space;
use App\Models\SpaceGame;
use App\Models\SpaceType;
use App\Models\User;
use App\Support\Settings;
use App\Workspace\BookingService;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SpaceGameTest extends TestCase
{
    use RefreshDatabase;

    private Space $ps5;

    private SpaceGame $fc;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        // Monday 2 November 2026, 8:00am in Uyo. Open Mon to Sat, 9am to 8pm.
        $this->travelTo('2026-11-02 07:00:00');
        app(Settings::class)->set('workspace.booking_destination', BookingService::DESTINATION_INTERNAL);

        // Added by migration, so staff can set up the PS5 straight away.
        $type = SpaceType::where('slug', 'gaming')->firstOrFail();
        $this->ps5 = Space::factory()->for(Location::factory())->for($type, 'type')->create([
            'name' => 'PS5', 'slug' => 'ps5', 'capacity' => 4, 'min_duration_minutes' => 60, 'buffer_minutes' => 0,
        ]);
        $this->ps5->rates()->create(['unit' => 'hour', 'price' => 100_000, 'is_active' => true]);
        $this->fc = SpaceGame::factory()->for($this->ps5)->create(['name' => 'EA FC 26', 'price' => 200_000]);
        SpaceGame::factory()->for($this->ps5)->create(['name' => 'GTA V', 'price' => 150_000, 'sort_order' => 1]);
        SpaceGame::factory()->for($this->ps5)->create(['name' => 'Old Game', 'is_active' => false, 'sort_order' => 2]);
    }

    /**
     * @return array<string, mixed>
     */
    private function booking(array $overrides = []): array
    {
        return $overrides + ['space' => 'ps5', 'date' => '2026-11-03', 'start_time' => '16:00', 'rate_unit' => 'hour', 'quantity' => 2, 'seats' => 2, 'game_id' => $this->fc->id];
    }

    public function test_the_ps5_lists_only_games_on_offer(): void
    {
        $this->getJson('/api/v1/workspace/spaces/ps5')
            ->assertOk()
            ->assertJsonCount(2, 'data.games')
            ->assertJsonPath('data.games.0.name', 'EA FC 26')
            ->assertJsonPath('data.games.0.price', 200_000);
    }

    public function test_booking_charges_the_chosen_games_hourly_price(): void
    {
        Sanctum::actingAs(User::factory()->create());

        // Two hours of EA FC 26 at ₦2,000 an hour, whatever the console's own rate.
        $this->postJson('/api/v1/bookings/quote', $this->booking())
            ->assertOk()
            ->assertJsonPath('data.total', 400_000)
            ->assertJsonPath('data.lines.0.label', 'PS5 · EA FC 26 · 2 hours');

        $reference = $this->postJson('/api/v1/bookings', $this->booking())
            ->assertCreated()
            ->assertJsonPath('data.game_name', 'EA FC 26')
            ->json('data.reference');

        $booking = Booking::where('reference', $reference)->firstOrFail();
        $this->assertSame($this->fc->id, $booking->space_game_id);
        $this->assertSame(400_000, $booking->invoice->total);
    }

    public function test_a_game_must_be_chosen_and_be_on_offer(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $retired = SpaceGame::where('name', 'Old Game')->value('id');

        $this->postJson('/api/v1/bookings/quote', $this->booking(['game_id' => null]))->assertUnprocessable()->assertJsonValidationErrors('game_id');
        $this->postJson('/api/v1/bookings/quote', $this->booking(['game_id' => $retired]))->assertUnprocessable()->assertJsonValidationErrors('game_id');
        $this->postJson('/api/v1/bookings/quote', $this->booking(['rate_unit' => 'day', 'quantity' => 1]))->assertUnprocessable()->assertJsonValidationErrors('rate_unit');
    }

    public function test_passes_do_not_pay_for_games(): void
    {
        $customer = User::factory()->create();
        CustomerPass::factory()->for($customer)->create(['space_type_ids' => [$this->ps5->space_type_id], 'credit_type' => 'hours', 'credits' => 10]);
        Sanctum::actingAs($customer);

        $this->postJson('/api/v1/bookings/quote', $this->booking(['use_pass' => true]))
            ->assertOk()
            ->assertJsonPath('data.total', 400_000)
            ->assertJsonPath('data.eligible_pass', null);
    }

    public function test_staff_set_the_games_and_their_prices(): void
    {
        Sanctum::actingAs(User::factory()->staff()->create()->assignRole(Role::OperationsManager->value));

        $this->putJson("/api/v1/admin/workspace/spaces/{$this->ps5->id}/games", [
            'games' => [
                ['id' => $this->fc->id, 'name' => 'EA FC 26', 'price' => 250_000],
                ['name' => 'Tekken 8', 'description' => '2 players', 'price' => 150_000, 'is_active' => false],
            ],
        ])->assertOk()
            ->assertJsonCount(2, 'data.games')
            ->assertJsonPath('data.games.0.id', $this->fc->id)
            ->assertJsonPath('data.games.0.price', 250_000)
            ->assertJsonPath('data.games.1.is_active', false);

        $this->assertSame(['EA FC 26', 'Tekken 8'], $this->ps5->games()->pluck('name')->all());

        $this->putJson("/api/v1/admin/workspace/spaces/{$this->ps5->id}/games", ['games' => [['name' => 'A', 'price' => 1], ['name' => 'a', 'price' => 1]]])
            ->assertUnprocessable()
            ->assertJsonValidationErrors('games.1.name');
    }

    public function test_a_space_with_games_can_be_saved_without_rates(): void
    {
        Sanctum::actingAs(User::factory()->staff()->create()->assignRole(Role::OperationsManager->value));

        $this->putJson("/api/v1/admin/workspace/spaces/{$this->ps5->id}", [
            'location_id' => $this->ps5->location_id, 'space_type_id' => $this->ps5->space_type_id, 'name' => 'PS5', 'capacity' => 4,
            'min_duration_minutes' => 60, 'buffer_minutes' => 0, 'min_notice_minutes' => 0, 'advance_booking_days' => 90, 'rates' => [],
        ])->assertOk();
    }
}
