<?php

namespace Tests\Feature;

use App\Enums\Role;
use App\Models\Announcement;
use App\Models\User;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AnnouncementTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        $this->admin = User::factory()->staff()->create()->assignRole(Role::SuperAdmin->value);
    }

    /**
     * @return array<string, mixed>
     */
    private function announcement(array $overrides = []): array
    {
        return $overrides + ['title' => 'Closed on Friday', 'body' => 'We reopen on Monday.', 'style' => 'banner', 'tone' => 'warning', 'placement' => 'both', 'is_active' => true];
    }

    public function test_live_announcements_show_where_they_are_placed(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/announcements', $this->announcement())->assertCreated();
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/announcements', $this->announcement(['title' => 'Customers only', 'placement' => 'dashboard', 'style' => 'popup']))->assertCreated();
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/announcements', $this->announcement(['title' => 'Switched off', 'is_active' => false]))->assertCreated();
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/announcements', $this->announcement(['title' => 'Next week', 'starts_at' => now()->addWeek()->toIso8601String()]))->assertCreated();
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/announcements', $this->announcement(['title' => 'Over', 'starts_at' => now()->subWeek()->toIso8601String(), 'ends_at' => now()->subDay()->toIso8601String()]))->assertCreated();

        $this->app['auth']->forgetGuards();
        $this->getJson('/api/v1/announcements?where=site')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Closed on Friday');
        $this->assertEqualsCanonicalizing(['Closed on Friday', 'Customers only'], collect($this->getJson('/api/v1/announcements?where=dashboard')->json('data'))->pluck('title')->all());

        $this->actingAs($this->admin)->getJson('/api/v1/admin/settings/announcements')
            ->assertJsonFragment(['title' => 'Next week', 'status' => 'scheduled'])
            ->assertJsonFragment(['title' => 'Over', 'status' => 'ended'])
            ->assertJsonFragment(['title' => 'Switched off', 'status' => 'off']);
    }

    public function test_links_need_button_text_and_a_safe_address(): void
    {
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/announcements', $this->announcement(['link_url' => 'javascript:alert(1)', 'link_text' => 'Go']))->assertJsonValidationErrors('link_url');
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/announcements', $this->announcement(['link_url' => '/workspace']))->assertJsonValidationErrors('link_text');
        $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/announcements', $this->announcement(['link_url' => '/workspace', 'link_text' => 'Book a desk']))->assertCreated();
    }

    public function test_editing_changes_the_version_so_people_see_it_again_and_only_settings_admins_manage_it(): void
    {
        $id = $this->actingAs($this->admin)->postJson('/api/v1/admin/settings/announcements', $this->announcement())->json('data.id');
        $before = Announcement::find($id)->updated_at->timestamp;
        $this->travel(5)->minutes();
        $this->actingAs($this->admin)->putJson("/api/v1/admin/settings/announcements/{$id}", $this->announcement(['title' => 'Closed on Friday and Saturday']))
            ->assertOk()
            ->assertJsonPath('data.version', fn (string $version) => (int) $version > $before);

        $frontDesk = User::factory()->staff()->create()->assignRole(Role::FrontDesk->value);
        $this->actingAs($frontDesk)->deleteJson("/api/v1/admin/settings/announcements/{$id}")->assertForbidden();
        $this->actingAs($this->admin)->deleteJson("/api/v1/admin/settings/announcements/{$id}")->assertOk();
    }
}
