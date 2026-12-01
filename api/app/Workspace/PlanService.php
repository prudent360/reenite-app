<?php

namespace App\Workspace;

use App\Enums\EmailTemplateKey;
use App\Enums\InvoiceStatus;
use App\Models\CustomerMembership;
use App\Models\CustomerPass;
use App\Models\Invoice;
use App\Models\MembershipPlan;
use App\Models\PassPlan;
use App\Models\User;
use App\Notifications\PlanNotification;
use App\Payments\InvoiceService;
use Illuminate\Support\Facades\DB;

/**
 * Buying flexible passes and memberships. Each purchase covers one period from when it's paid.
 * A renewal is a new purchase linked to the current one; it starts when the current one ends.
 */
class PlanService
{
    /** Days an unpaid new purchase waits before it's called off. */
    public const ABANDON_DAYS = 7;

    public function __construct(private InvoiceService $invoices, private BookingService $bookings, private MailboxService $mailboxes) {}

    /**
     * Creates the pass (waiting for payment) and its invoice.
     */
    public function buyPass(User $customer, PassPlan $plan, ?CustomerPass $renewalOf = null): CustomerPass
    {
        // Renewing an existing plan doesn't depend on whether new bookings are taken on this site.
        if (! $renewalOf) {
            $this->bookings->assertOpen();
        }
        abort_unless($plan->is_active, 422, 'This pass is not available right now.');
        $plan->loadMissing('spaceTypes');

        // Buying the same pass again while one is waiting for payment carries on with that one.
        if (! $renewalOf && ($waiting = $this->waitingPurchase(CustomerPass::class, 'pass_plan_id', $customer, $plan->id))) {
            return $waiting;
        }

        return DB::transaction(function () use ($customer, $plan, $renewalOf) {
            $pass = CustomerPass::create([
                'user_id' => $customer->id,
                'pass_plan_id' => $plan->id,
                'name' => $plan->name,
                'credit_type' => $plan->credit_type,
                'credits' => $plan->credits,
                'period' => $plan->period,
                'location_id' => $plan->location_id,
                'space_type_ids' => $plan->spaceTypes->pluck('id')->all(),
                'status' => CustomerPass::PENDING,
                'renewal_of_id' => $renewalOf?->id,
                'auto_renew' => $renewalOf->auto_renew ?? false,
            ]);

            $invoice = $this->invoices->create($customer, [['description' => "{$plan->name} pass (".$plan->allowanceLabel().')'.($renewalOf ? ' renewal' : ''), 'quantity' => 1, 'unit_amount' => $plan->price]], $this->dueDate($renewalOf), $renewalOf ? 'Pass renewal' : 'Flexible pass', null, notify: false);
            $invoice->source()->associate($pass)->save();
            $pass->update(['invoice_id' => $invoice->id]);

            return $pass->refresh();
        });
    }

    public function buyMembership(User $customer, MembershipPlan $plan, ?CustomerMembership $renewalOf = null, bool $evenIfBookingPaused = false): CustomerMembership
    {
        // A virtual address is not a space booking, so it stays on sale while online booking is paused.
        if (! $renewalOf && ! $evenIfBookingPaused) {
            $this->bookings->assertOpen();
        }
        abort_unless($plan->is_active, 422, 'This membership is not available right now.');

        // Buying the same membership again while one is waiting for payment carries on with that one.
        if (! $renewalOf && ($waiting = $this->waitingPurchase(CustomerMembership::class, 'membership_plan_id', $customer, $plan->id))) {
            return $waiting;
        }

        return DB::transaction(function () use ($customer, $plan, $renewalOf) {
            $membership = CustomerMembership::create([
                'user_id' => $customer->id,
                'membership_plan_id' => $plan->id,
                'name' => $plan->name,
                'discount_percent' => $plan->booking_discount_percent,
                'billing_period' => $plan->billing_period,
                'status' => CustomerMembership::PENDING,
                'renewal_of_id' => $renewalOf?->id,
                'auto_renew' => $renewalOf->auto_renew ?? false,
            ]);

            $invoice = $this->invoices->create($customer, [['description' => "{$plan->name} membership (1 {$plan->billing_period})".($renewalOf ? ' renewal' : ''), 'quantity' => 1, 'unit_amount' => $plan->price]], $this->dueDate($renewalOf), $renewalOf ? 'Membership renewal' : 'Membership', null, notify: false);
            $invoice->source()->associate($membership)->save();
            $membership->update(['invoice_id' => $invoice->id]);

            return $membership->refresh();
        });
    }

    /**
     * A renewal is due when the current period ends; a new purchase is due today.
     */
    private function dueDate(CustomerPass|CustomerMembership|null $renewalOf): string
    {
        return ($renewalOf?->ends_at && $renewalOf->ends_at->isFuture() ? $renewalOf->ends_at : now())
            ->timezone((string) config('app.display_timezone'))->toDateString();
    }

    /**
     * Paid: the period starts now, or for a renewal paid early, when the current period ends.
     */
    public function activate(CustomerPass|CustomerMembership $plan): void
    {
        if ($plan->status !== CustomerPass::PENDING) {
            return;
        }

        $plan->loadMissing('renewalOf');
        $previousEnd = $plan->renewalOf?->ends_at;
        $startsAt = $previousEnd && $previousEnd->isFuture() ? $previousEnd->copy() : now();
        $endsAt = $plan->periodEndFrom($startsAt);
        $plan->update(['status' => CustomerPass::ACTIVE, 'starts_at' => $startsAt, 'ends_at' => $endsAt, 'renewal_failure' => null]);
        if ($plan instanceof CustomerMembership) {
            // Virtual office plans open (or extend) the member's mailbox.
            $this->mailboxes->openForMembership($plan);
        }

        $plan->loadMissing('user');
        $plan->user->notify(new PlanNotification($plan instanceof CustomerPass ? EmailTemplateKey::PassActivated : EmailTemplateKey::MembershipActivated, $plan));
    }

    /**
     * Ends passes and memberships whose period is over.
     */
    /**
     * The customer's unpaid purchase of this plan, if one is waiting (not a renewal, nothing paid).
     *
     * @param  class-string<CustomerPass>|class-string<CustomerMembership>  $model
     */
    private function waitingPurchase(string $model, string $planColumn, User $customer, int $planId): CustomerPass|CustomerMembership|null
    {
        return $model::query()
            ->where('user_id', $customer->id)
            ->where($planColumn, $planId)
            ->where('status', CustomerPass::PENDING)
            ->whereNull('renewal_of_id')
            ->whereHas('invoice', fn ($invoice) => $invoice->where('status', InvoiceStatus::Unpaid->value)->where('amount_paid', 0))
            ->latest('id')
            ->first();
    }

    /**
     * Whether the customer can call off this unpaid purchase themselves (not a staff-raised invoice,
     * not a renewal, nothing paid and no transfer being checked).
     */
    public function canCancel(Invoice $invoice): bool
    {
        $plan = $invoice->source;

        return ($plan instanceof CustomerPass || $plan instanceof CustomerMembership)
            && $plan->status === CustomerPass::PENDING
            && $plan->renewal_of_id === null
            && $invoice->status === InvoiceStatus::Unpaid
            && $invoice->amount_paid === 0
            && ! $invoice->hasPendingTransfer();
    }

    /**
     * Calls off an unpaid pass or membership purchase: the plan is cancelled and its invoice voided.
     */
    public function cancelUnpaid(Invoice $invoice): void
    {
        abort_unless($this->canCancel($invoice), 422, "This invoice can't be cancelled. Please contact us if you think it's wrong.");

        DB::transaction(function () use ($invoice) {
            $invoice->source->update(['status' => CustomerPass::CANCELLED]);
            $invoice->update(['status' => InvoiceStatus::Void, 'voided_at' => now()]);
        });
    }

    /**
     * New pass and membership purchases still unpaid after a week are called off, so a checkout
     * someone walked away from doesn't sit in their billing as owed forever.
     */
    public function abandonUnpaidPurchases(): int
    {
        $count = 0;
        foreach ([CustomerPass::class, CustomerMembership::class] as $model) {
            $model::query()
                ->where('status', CustomerPass::PENDING)
                ->whereNull('renewal_of_id')
                ->where('created_at', '<=', now()->subDays(self::ABANDON_DAYS))
                ->with('invoice')
                ->chunkById(100, function ($plans) use (&$count) {
                    foreach ($plans as $plan) {
                        if (! $plan->invoice || ! $this->canCancel($plan->invoice->setRelation('source', $plan))) {
                            continue;
                        }
                        $this->cancelUnpaid($plan->invoice);
                        $count++;
                    }
                });
        }

        return $count;
    }

    public function expireEnded(): int
    {
        return CustomerPass::where('status', CustomerPass::ACTIVE)->where('ends_at', '<=', now())->update(['status' => CustomerPass::EXPIRED, 'updated_at' => now()])
            + CustomerMembership::where('status', CustomerMembership::ACTIVE)->where('ends_at', '<=', now())->update(['status' => CustomerMembership::EXPIRED, 'updated_at' => now()]);
    }
}
