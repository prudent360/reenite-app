<?php

namespace Tests\Feature\Workspace;

use App\Enums\Role;
use App\Models\Location;
use App\Models\User;
use App\Models\Visitor;
use App\Notifications\VisitorArrivedNotification;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class VisitorTest extends TestCase
{
    use RefreshDatabase;

    private User $member;

    private User $frontDesk;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        // Monday 2 November 2026, 10:00am in Uyo.
        $this->travelTo('2026-11-02 09:00:00');
        Location::factory()->create(['name' => 'Reenite Uyo']);
        $this->member = User::factory()->create(['name' => 'Ada Obi']);
        $this->frontDesk = User::factory()->staff()->create()->assignRole(Role::FrontDesk->value);
    }

    public function test_a_member_registers_a_guest_and_the_desk_signs_them_in_and_out(): void
    {
        Notification::fake();

        $visitor = $this->actingAs($this->member)->postJson('/api/v1/visitors', ['name' => 'Emeka Bassey', 'phone' => '08031234567', 'visit_date' => '2026-11-02', 'purpose' => 'Contract signing'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'expected')
            ->assertJsonPath('data.location.name', 'Reenite Uyo')
            ->json('data');
        $token = basename($visitor['pass_url']);

        // The guest's pass shows the code to give at the desk, without the member's contact details.
        $this->getJson("/api/v1/visit/{$token}")
            ->assertOk()
            ->assertJsonPath('data.code', $visitor['code'])
            ->assertJsonPath('data.host_name', 'Ada Obi')
            ->assertJsonMissingPath('data.phone');

        $this->actingAs($this->member)->getJson('/api/v1/admin/visitors')->assertForbidden();
        $this->actingAs($this->frontDesk)->getJson('/api/v1/admin/visitors?search='.strtolower($visitor['code']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.host.name', 'Ada Obi')
            ->assertJsonMissingPath('data.0.pass_url');

        $this->actingAs($this->frontDesk)->postJson("/api/v1/admin/visitors/{$visitor['id']}/sign-in")
            ->assertOk()
            ->assertJsonPath('data.status', 'here')
            ->assertJsonPath('data.signed_in_by', $this->frontDesk->name);
        Notification::assertSentTo($this->member, VisitorArrivedNotification::class);

        $this->actingAs($this->frontDesk)->postJson("/api/v1/admin/visitors/{$visitor['id']}/sign-in")->assertUnprocessable();
        $this->actingAs($this->frontDesk)->postJson("/api/v1/admin/visitors/{$visitor['id']}/sign-out")
            ->assertOk()
            ->assertJsonPath('data.status', 'left');
    }

    public function test_guests_are_only_signed_in_on_their_day_and_not_after_the_member_cancels(): void
    {
        $tomorrow = Visitor::factory()->for($this->member, 'host')->create(['visit_date' => '2026-11-03']);
        $cancelled = Visitor::factory()->for($this->member, 'host')->create();

        $this->actingAs($this->frontDesk)->postJson("/api/v1/admin/visitors/{$tomorrow->id}/sign-in")
            ->assertUnprocessable()
            ->assertJsonPath('message', "{$tomorrow->name} is expected on 3 Nov, not today.");

        $this->actingAs(User::factory()->create())->postJson("/api/v1/visitors/{$cancelled->id}/cancel")->assertNotFound();
        $this->actingAs($this->member)->postJson("/api/v1/visitors/{$cancelled->id}/cancel")->assertOk()->assertJsonPath('data.status', 'cancelled');
        $this->actingAs($this->frontDesk)->postJson("/api/v1/admin/visitors/{$cancelled->id}/sign-in")->assertUnprocessable();
        $this->actingAs($this->frontDesk)->getJson('/api/v1/admin/visitors')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_visits_must_be_today_or_within_thirty_days(): void
    {
        $this->actingAs($this->member)->postJson('/api/v1/visitors', ['name' => 'Late', 'visit_date' => '2026-11-01'])
            ->assertUnprocessable()->assertJsonValidationErrors('visit_date');
        $this->actingAs($this->member)->postJson('/api/v1/visitors', ['name' => 'Far', 'visit_date' => '2026-12-20'])
            ->assertUnprocessable()->assertJsonValidationErrors('visit_date');
    }

    public function test_the_desk_signs_in_a_walk_in_for_a_member(): void
    {
        Notification::fake();

        $this->actingAs($this->frontDesk)->getJson('/api/v1/admin/visitors/hosts?search=Ada')
            ->assertOk()
            ->assertJsonPath('data.0.id', $this->member->id)
            ->assertJsonCount(1, 'data');

        $this->actingAs($this->frontDesk)->postJson('/api/v1/admin/visitors', ['host_id' => $this->member->id, 'name' => 'Walk-in Guest'])
            ->assertCreated()
            ->assertJsonPath('data.status', 'here')
            ->assertJsonPath('data.walk_in', true);
        Notification::assertSentTo($this->member, VisitorArrivedNotification::class);
    }
}
