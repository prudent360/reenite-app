<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\AccountMember;
use App\Models\Business;
use App\Models\User;
use App\Notifications\TeamInviteNotification;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Tests\TestCase;

class TeamTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        $this->owner = User::factory()->create(['name' => 'Ada Obi']);
    }

    /**
     * Invites through the API (checking the email goes out), then issues a fresh link token to use,
     * since only its hash is stored.
     */
    private function inviteToken(string $email, string $role = AccountMember::MANAGER): string
    {
        Notification::fake();
        $this->actingAs($this->owner)->postJson('/api/v1/team', ['email' => $email, 'role' => $role])->assertSuccessful();
        Notification::assertSentTimes(TeamInviteNotification::class, 1);

        return AccountMember::where('email', $email)->firstOrFail()->issueInviteToken();
    }

    /**
     * @return array<string, mixed>
     */
    private function business(string $name): array
    {
        return ['name' => $name, 'entity_type' => Business::COMPANY, 'vat_registered' => false, 'has_employees' => false, 'financial_year_end_month' => 12];
    }

    private function openAs(User $member): string
    {
        $membership = AccountMember::where('user_id', $member->id)->firstOrFail();

        return $this->actingAs($member)->postJson("/api/v1/team/shared/{$membership->id}/open")->assertOk()->json('token');
    }

    public function test_an_invited_person_accepts_with_the_matching_email_and_opens_the_account(): void
    {
        $token = $this->inviteToken('accountant@example.com');
        $this->assertNotSame('', $token);

        $this->getJson("/api/v1/team-invitations/{$token}")
            ->assertOk()
            ->assertJsonPath('data.owner_name', 'Ada Obi')
            ->assertJsonPath('data.has_account', false);

        $someoneElse = User::factory()->create(['email' => 'other@example.com']);
        $this->actingAs($someoneElse)->postJson("/api/v1/team/invitations/{$token}/accept")->assertForbidden();

        $accountant = User::factory()->create(['email' => 'accountant@example.com', 'name' => 'Bola Ade']);
        $this->actingAs($accountant)->postJson("/api/v1/team/invitations/{$token}/accept")->assertOk()->assertJsonPath('data.0.owner_name', 'Ada Obi');
        $this->getJson("/api/v1/team-invitations/{$token}")->assertNotFound();

        $token = $this->openAs($accountant);
        $this->app['auth']->forgetGuards();
        $this->withToken($token)->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.id', $this->owner->id)
            ->assertJsonPath('data.team_access.member_name', 'Bola Ade')
            ->assertJsonPath('data.team_access.role', 'manager');
    }

    public function test_members_are_kept_out_of_owner_only_pages_and_viewers_are_read_only(): void
    {
        $manager = User::factory()->create();
        $viewer = User::factory()->create();
        AccountMember::factory()->accepted($manager)->create(['owner_id' => $this->owner->id]);
        AccountMember::factory()->accepted($viewer)->viewer()->create(['owner_id' => $this->owner->id]);

        $managerToken = $this->openAs($manager);
        $viewerToken = $this->openAs($viewer);
        $this->app['auth']->forgetGuards();

        $this->withToken($managerToken)->putJson('/api/v1/profile', ['name' => 'Hijacked'])->assertForbidden();
        $this->withToken($managerToken)->getJson('/api/v1/team')->assertForbidden();
        $this->withToken($managerToken)->postJson('/api/v1/businesses', $this->business('Obi Foods Ltd'))->assertStatus(201);
        $this->app['auth']->forgetGuards();

        $this->withToken($viewerToken)->getJson('/api/v1/businesses')->assertOk();
        $this->withToken($viewerToken)->postJson('/api/v1/businesses', $this->business('Viewer Ltd'))
            ->assertForbidden()
            ->assertJsonPath('message', "You can view Ada Obi's account but not make changes. Ask them to make you a manager.");
        $this->withToken($viewerToken)->postJson('/api/v1/notifications/read')->assertSuccessful();
        $this->assertSame('Ada Obi', $this->owner->refresh()->name);
    }

    public function test_removing_a_member_ends_their_session_straight_away(): void
    {
        $member = User::factory()->create();
        $membership = AccountMember::factory()->accepted($member)->create(['owner_id' => $this->owner->id]);
        $token = $this->openAs($member);

        $this->actingAs($this->owner)->deleteJson("/api/v1/team/{$membership->id}")->assertOk();
        $this->app['auth']->forgetGuards();

        $this->withToken($token)->getJson('/api/v1/auth/me')->assertUnauthorized();
    }

    public function test_owners_manage_their_team_and_cannot_invite_themselves_or_staff(): void
    {
        Notification::fake();
        $staff = User::factory()->staff()->create()->assignRole(Role::FrontDesk->value);

        $this->actingAs($this->owner)->postJson('/api/v1/team', ['email' => $this->owner->email, 'role' => 'manager'])->assertJsonValidationErrors('email');
        $this->actingAs($this->owner)->postJson('/api/v1/team', ['email' => $staff->email, 'role' => 'manager'])->assertJsonValidationErrors('email');

        $id = $this->actingAs($this->owner)->postJson('/api/v1/team', ['email' => 'cofounder@example.com', 'role' => 'viewer'])
            ->assertCreated()
            ->assertJsonPath('data.0.status', 'invited')
            ->json('data.0.id');
        $this->actingAs($this->owner)->putJson("/api/v1/team/{$id}", ['role' => 'manager'])->assertOk()->assertJsonPath('data.0.role', 'manager');

        $stranger = User::factory()->create();
        $this->actingAs($stranger)->deleteJson("/api/v1/team/{$id}")->assertNotFound();

        $this->travel(AccountMember::INVITE_DAYS + 1)->days();
        $this->actingAs($this->owner)->getJson('/api/v1/team')->assertJsonPath('data.0.status', 'expired');
    }
}
