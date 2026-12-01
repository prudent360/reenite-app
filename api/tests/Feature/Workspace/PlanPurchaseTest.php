<?php

namespace Tests\Feature\Workspace;

use App\Enums\InvoiceStatus;
use App\Models\CustomerPass;
use App\Models\Invoice;
use App\Models\PassPlan;
use App\Models\User;
use App\Support\Settings;
use App\Workspace\BookingService;
use App\Workspace\PlanService;
use Database\Seeders\RolesAndPermissionsSeeder;
use Database\Seeders\SettingsSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PlanPurchaseTest extends TestCase
{
    use RefreshDatabase;

    private User $customer;

    private PassPlan $plan;

    protected function setUp(): void
    {
        parent::setUp();

        $this->seed([RolesAndPermissionsSeeder::class, SettingsSeeder::class]);
        app(Settings::class)->set('workspace.booking_destination', BookingService::DESTINATION_INTERNAL);
        $this->customer = User::factory()->create();
        $this->plan = PassPlan::factory()->create(['price' => 1_200_000]);
    }

    private function buy(): int
    {
        return $this->actingAs($this->customer)->postJson('/api/v1/plans/passes', ['pass_plan_id' => $this->plan->id])->assertSuccessful()->json('invoice_id');
    }

    public function test_buying_the_same_pass_again_reuses_the_waiting_invoice(): void
    {
        $first = $this->buy();
        $this->assertSame($first, $this->buy());
        $this->assertSame(1, Invoice::where('user_id', $this->customer->id)->count());
    }

    public function test_customers_cancel_an_unpaid_pass_they_no_longer_want(): void
    {
        $invoiceId = $this->buy();

        $this->actingAs($this->customer)->getJson("/api/v1/billing/invoices/{$invoiceId}")->assertJsonPath('data.can_cancel', true);
        $this->actingAs(User::factory()->create())->postJson("/api/v1/billing/invoices/{$invoiceId}/cancel")->assertNotFound();
        $this->actingAs($this->customer)->postJson("/api/v1/billing/invoices/{$invoiceId}/cancel")
            ->assertOk()
            ->assertJsonPath('data.status', 'void')
            ->assertJsonPath('data.can_cancel', false);

        $this->assertSame(CustomerPass::CANCELLED, CustomerPass::firstWhere('invoice_id', $invoiceId)->status);
        // Buying again starts a fresh one.
        $this->assertNotSame($invoiceId, $this->buy());
    }

    public function test_staff_raised_invoices_cannot_be_cancelled_by_the_customer(): void
    {
        $invoice = Invoice::factory()->for($this->customer)->create();

        $this->actingAs($this->customer)->getJson("/api/v1/billing/invoices/{$invoice->id}")->assertJsonPath('data.can_cancel', false);
        $this->actingAs($this->customer)->postJson("/api/v1/billing/invoices/{$invoice->id}/cancel")->assertUnprocessable();
        $this->assertSame(InvoiceStatus::Unpaid, $invoice->fresh()->status);
    }

    public function test_unpaid_purchases_are_called_off_after_a_week(): void
    {
        $invoiceId = $this->buy();

        $this->travel(PlanService::ABANDON_DAYS - 1)->days();
        $this->artisan('plans:expire')->assertSuccessful();
        $this->assertSame(InvoiceStatus::Unpaid, Invoice::find($invoiceId)->status);

        $this->travel(2)->days();
        $this->artisan('plans:expire')->assertSuccessful();
        $this->assertSame(InvoiceStatus::Void, Invoice::find($invoiceId)->status);
        $this->assertSame(CustomerPass::CANCELLED, CustomerPass::firstWhere('invoice_id', $invoiceId)->status);
    }
}
