<?php

namespace App\Workspace;

use App\Enums\BookingStatus;
use App\Enums\EmailTemplateKey;
use App\Enums\InvoiceStatus;
use App\Enums\PaymentStatus;
use App\Models\Addon;
use App\Models\Booking;
use App\Models\CustomerPass;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\Space;
use App\Models\SpaceRate;
use App\Models\User;
use App\Notifications\BookingNotification;
use App\Notifications\StaffAlertNotification;
use App\Payments\InvoiceService;
use App\Payments\PaymentService;
use App\Support\FrontendLinks;
use App\Support\Money;
use App\Support\MutedNotifications;
use App\Support\Settings;
use App\Support\StaffAlerts;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Everything that happens to a booking: pricing, holding the slot, confirming once paid,
 * approval, cancellation with refunds, and check-in at the front desk.
 */
class BookingService
{
    /**
     * Minutes a slot is held while the customer pays online.
     */
    public const HOLD_MINUTES = 15;

    /**
     * Hours a customer has to pay once staff approve a booking request.
     */
    public const APPROVED_HOLD_HOURS = 24;

    public const DESTINATION_EXTERNAL = 'external';

    public const DESTINATION_INTERNAL = 'internal';

    public function __construct(
        private Availability $availability,
        private InvoiceService $invoices,
        private PaymentService $payments,
        private Settings $settings,
        private SeatPlanner $seatPlanner,
        private Waitlist $waitlist,
        private MutedNotifications $muted,
    ) {}

    /**
     * Whether bookings are taken on this site, or sent to the separate booking site.
     */
    public function isOpen(): bool
    {
        return $this->settings->get('workspace.booking_destination', self::DESTINATION_EXTERNAL) === self::DESTINATION_INTERNAL;
    }

    public function externalUrl(): string
    {
        return (string) $this->settings->get('workspace.external_booking_url', 'https://book.reenite.com');
    }

    public function assertOpen(): void
    {
        if (! $this->isOpen()) {
            throw new HttpException(403, 'Online booking on this site is paused. Please book at '.$this->externalUrl().'.');
        }
    }

    /**
     * Prices a booking without saving anything.
     *
     * `walk_in` and `pass_id` are set only by the front desk (see checkInWithPass): someone already
     * at reception needs no notice, and the desk picks which pass pays. `staff` is set when staff
     * book for a customer (see createForCustomer): no notice, no booking-ahead limit, no approval,
     * and the time may already have passed.
     *
     * Spaces with active packages are booked by package (`package_id`): one session at the package's
     * price and length, instead of a rate. Passes don't cover packages. Spaces with active games
     * (the PS5) are booked by the hour with a game chosen (`game_id`), at that game's hourly price.
     *
     * @param  array{date: string, start_time?: string|null, rate_unit: string, quantity: int, seats: int, seat_ids?: list<int>|null, addons?: list<array{id: int, quantity: int}>, use_pass?: bool, pass_id?: int, walk_in?: bool, staff?: bool, package_id?: int|null, game_id?: int|null}  $input
     * @return array<string, mixed>
     */
    public function quote(Space $space, array $input, ?User $customer, ?int $ignoreBookingId = null): array
    {
        $space->loadMissing(['location', 'type', 'cancellationPolicy', 'rates', 'addons', 'packages', 'games']);
        abort_unless($space->is_active && $space->location->is_active && $space->type->is_active, 404);
        $byStaff = (bool) ($input['staff'] ?? false);
        if (($input['walk_in'] ?? false) || $byStaff) {
            // Not saved: only this quote ignores the space's minimum notice.
            $space->min_notice_minutes = 0;
        }
        if ($byStaff) {
            // Also not saved: staff can book any date, and booking it themselves is the approval.
            $space->advance_booking_days = null;
            $space->requires_approval = false;
        }

        $package = null;
        $game = null;
        $packages = $space->packages->where('is_active', true);
        $games = $space->games->where('is_active', true);
        if ($packages->isNotEmpty()) {
            $package = $packages->firstWhere('id', (int) ($input['package_id'] ?? 0));
            if (! $package) {
                throw ValidationException::withMessages(['package_id' => "Choose a package for {$space->name}."]);
            }
            $input['rate_unit'] = SpaceRate::PACKAGE;
            $input['quantity'] = 1;
            $input['use_pass'] = false;
        } elseif ($games->isNotEmpty()) {
            // Games spaces are booked by the hour at the chosen game's price. Passes don't cover games.
            $game = $games->firstWhere('id', (int) ($input['game_id'] ?? 0));
            if (! $game) {
                throw ValidationException::withMessages(['game_id' => "Choose a game to play on {$space->name}."]);
            }
            if ($input['rate_unit'] !== 'hour') {
                throw ValidationException::withMessages(['rate_unit' => "{$space->name} is booked by the hour."]);
            }
            $input['use_pass'] = false;
            $rate = new SpaceRate(['unit' => 'hour', 'price' => $game->price, 'is_active' => true]);
        } else {
            $rate = $space->rates->first(fn ($rate) => $rate->unit === $input['rate_unit'] && $rate->is_active);
            if (! $rate) {
                throw ValidationException::withMessages(['rate_unit' => "{$space->name} can't be booked by the {$input['rate_unit']}."]);
            }
        }

        $quantity = (int) $input['quantity'];
        $seats = (int) $input['seats'];
        [$startsAt, $endsAt] = $this->availability->window($space, $input['date'], $input['rate_unit'], $quantity, $input['start_time'] ?? null, $package?->duration_minutes);
        $this->availability->assertBookable($space, $startsAt, $endsAt, $input['rate_unit'], $seats, $ignoreBookingId, $customer?->id, allowPast: $byStaff);

        // Chosen seats are optional: with none chosen, the booking gets the first free seats.
        $seatIds = array_values(array_map('intval', $input['seat_ids'] ?? []));
        if ($seatIds !== []) {
            $this->seatPlanner->assertChoice($space, $startsAt, $endsAt, $seatIds, $seats, $ignoreBookingId, $customer?->id);
        }

        if ($package) {
            // A package is one session at a set price, however many people come.
            $subtotal = $package->price;
            $lines = [['label' => "{$space->name} · {$package->name} package ({$package->durationLabel()})", 'amount' => $subtotal]];
        } else {
            // Shared spaces (hot desks) are priced per person; a whole room is priced once.
            $people = $space->isShared() ? $seats : 1;
            $subtotal = $rate->price * $quantity * $people;
            $lines = [[
                'label' => $space->name.($game ? " · {$game->name}" : '').' · '.$quantity.' '.str($input['rate_unit'])->plural($quantity).($people > 1 ? " × {$people} people" : ''),
                'amount' => $subtotal,
            ]];
        }

        $hours = max(1, (int) ceil($startsAt->diffInMinutes($endsAt, true) / 60));
        $addons = [];
        foreach ($input['addons'] ?? [] as $requested) {
            $addon = $space->addons->first(fn (Addon $addon) => $addon->id === (int) $requested['id'] && $addon->is_active);
            if (! $addon) {
                throw ValidationException::withMessages(['addons' => 'One of the extras is not available for this space.']);
            }
            $count = (int) $requested['quantity'];
            if ($count < 1) {
                continue;
            }
            if ($addon->max_quantity && $count > $addon->max_quantity) {
                throw ValidationException::withMessages(['addons' => "You can add up to {$addon->max_quantity} of {$addon->name}."]);
            }
            $multiplier = match ($addon->charge_type) {
                'per_hour' => $hours,
                'per_person' => $seats,
                default => 1,
            };
            $total = $addon->price * $count * $multiplier;
            $addons[] = ['addon_id' => $addon->id, 'name' => $addon->name, 'charge_type' => $addon->charge_type, 'quantity' => $count, 'unit_price' => $addon->price * $multiplier, 'total' => $total];
            $lines[] = ['label' => $addon->name.($count > 1 ? " × {$count}" : ''), 'amount' => $total];
        }
        $addonsTotal = array_sum(array_column($addons, 'total'));

        $discount = 0;
        $discountLabel = null;
        $pass = null;
        $credits = $game ? null : $this->creditsNeeded($input['rate_unit'], $startsAt, $endsAt, $space);
        $eligiblePass = $customer && $credits !== null ? $this->usablePass($customer, $space, $startsAt, $endsAt, $credits, $input['pass_id'] ?? null) : null;
        $creditsNeeded = $eligiblePass ? ($eligiblePass->credit_type === 'hours' ? $credits['hours'] : $credits['days']) : 0;

        if (($input['use_pass'] ?? false) && $eligiblePass) {
            // The pass pays for the space; extras are still charged.
            $pass = $eligiblePass;
            $discount = $subtotal;
            $discountLabel = $pass->name.' ('.$creditsNeeded.' '.str($pass->credit_type === 'hours' ? 'hour' : 'visit')->plural($creditsNeeded).')';
        } elseif ($membership = $customer?->activeMembership()) {
            if ($membership->discount_percent > 0) {
                $discount = intdiv($subtotal * $membership->discount_percent, 100);
                $discountLabel = "{$membership->name} membership ({$membership->discount_percent}% off)";
            }
        }
        if ($discount > 0) {
            $lines[] = ['label' => $discountLabel, 'amount' => -$discount];
        }

        return [
            'space' => $space,
            'starts_at' => $startsAt,
            'ends_at' => $endsAt,
            'rate_unit' => $input['rate_unit'],
            'package' => $package,
            'game' => $game,
            'quantity' => $quantity,
            'seats' => $seats,
            'seat_ids' => $seatIds,
            'lines' => $lines,
            'subtotal' => $subtotal,
            'addons' => $addons,
            'addons_total' => $addonsTotal,
            'discount' => $discount,
            'discount_label' => $discountLabel,
            'total' => max(0, $subtotal + $addonsTotal - $discount),
            'pass' => $pass,
            'pass_credits' => $pass ? $creditsNeeded : 0,
            'eligible_pass' => $eligiblePass ? ['id' => $eligiblePass->id, 'name' => $eligiblePass->name, 'credits_needed' => $creditsNeeded, 'credits_left' => $eligiblePass->creditsLeft()] : null,
            'requires_approval' => $space->requires_approval,
        ];
    }

    /**
     * Holds the slot and raises the invoice. Free bookings (fully covered by a pass) confirm at once;
     * spaces that need approval wait for staff before anyone pays.
     *
     * @param  array<string, mixed>  $input
     */
    public function create(Space $space, array $input, User $customer): Booking
    {
        $this->assertOpen();

        $booking = DB::transaction(function () use ($space, $input, $customer) {
            // Serialises bookings for this space so two people can't take the same slot.
            Space::whereKey($space->id)->lockForUpdate()->first();
            $quote = $this->quote($space->fresh(), $input, $customer);
            abort_if(isset($input['pass_id']) && ! $quote['pass'], 422, 'That pass no longer covers this booking.');

            $this->spendPassCredits($quote);

            $status = match (true) {
                $quote['requires_approval'] => BookingStatus::PendingApproval,
                $quote['total'] === 0 => BookingStatus::Confirmed,
                default => BookingStatus::Held,
            };

            $booking = $this->persist($space, $quote, $customer, $status, [
                'paid_via' => $status === BookingStatus::Confirmed ? ($quote['pass'] ? 'pass' : 'free') : null,
                'hold_expires_at' => $status === BookingStatus::Held ? now()->addMinutes(self::HOLD_MINUTES) : null,
                'notes' => $input['notes'] ?? null,
            ]);

            if ($status === BookingStatus::Held) {
                $this->raiseInvoice($booking, $quote['lines']);
            }

            return $booking;
        });

        $booking->load('user');
        match ($booking->status) {
            BookingStatus::Confirmed => $this->announceConfirmed($booking),
            BookingStatus::PendingApproval => $this->announceRequest($booking),
            default => null,
        };

        return $booking->refresh();
    }

    /**
     * Staff booking on a customer's behalf: someone at the desk or on the phone, or a visit that
     * already happened. Notice, booking-ahead limits and approval don't apply, and the time may be
     * in the past. Bookings that have already ended are saved as completed.
     *
     * How it's settled:
     * - pending: the customer pays online, with a day to do it (as after an approval). Only for
     *   bookings that haven't started yet.
     * - cash, pos or bank_transfer: staff have the money, so the payment is recorded and it confirms.
     * - complimentary: nothing to pay.
     *
     * With `$notifyCustomer` off the customer isn't messaged about it at all; staff alerts still go.
     *
     * @param  array<string, mixed>  $input  as for quote, plus notes
     * @param  'pending'|'cash'|'pos'|'bank_transfer'|'complimentary'  $settlement
     */
    public function createForCustomer(Space $space, array $input, User $customer, User $staff, string $settlement, bool $notifyCustomer = true, ?string $paymentNote = null, ?string $paidOn = null): Booking
    {
        $book = fn () => $this->storeForCustomer($space, ['staff' => true] + $input, $customer, $staff, $settlement, $paymentNote, $paidOn);

        return $notifyCustomer ? $book() : $this->muted->for($customer, $book);
    }

    /**
     * @param  array<string, mixed>  $input
     */
    private function storeForCustomer(Space $space, array $input, User $customer, User $staff, string $settlement, ?string $paymentNote, ?string $paidOn): Booking
    {
        $booking = DB::transaction(function () use ($space, $input, $customer, $staff, $settlement) {
            Space::whereKey($space->id)->lockForUpdate()->first();
            $quote = $this->quote($space->fresh(), $input, $customer);
            if ($settlement === 'pending' && $quote['total'] > 0 && $quote['starts_at']->isPast()) {
                throw ValidationException::withMessages(['settlement' => 'This booking has already started, so record how it was paid or mark it complimentary.']);
            }

            $this->spendPassCredits($quote);

            $complimentary = $settlement === 'complimentary' && $quote['total'] > 0;
            if ($complimentary) {
                $quote['discount'] = $quote['subtotal'] + $quote['addons_total'];
                $quote['discount_label'] = $quote['discount_label'] ? "{$quote['discount_label']} + complimentary" : 'Complimentary';
                $quote['total'] = 0;
            }
            $status = $quote['total'] === 0 ? BookingStatus::Confirmed : BookingStatus::Held;

            $booking = $this->persist($space, $quote, $customer, $status, [
                'created_by' => $staff->id,
                'paid_via' => $status === BookingStatus::Confirmed ? ($quote['pass'] && ! $complimentary ? 'pass' : 'free') : null,
                'hold_expires_at' => $status === BookingStatus::Held ? now()->addHours(self::APPROVED_HOLD_HOURS) : null,
                'notes' => $input['notes'] ?? null,
            ]);
            if ($status === BookingStatus::Held) {
                $this->raiseInvoice($booking, $quote['lines']);
            }

            return $booking;
        });

        $booking->load(['user', 'invoice']);
        if ($booking->status === BookingStatus::Confirmed) {
            $this->announceConfirmed($booking);
        } elseif ($settlement === 'pending') {
            $booking->user->notify(new BookingNotification(EmailTemplateKey::BookingAwaitingPayment, $booking, [
                'hold_expires' => $booking->hold_expires_at->timezone((string) config('app.display_timezone'))->format('j M Y, g:ia'),
            ]));
        } else {
            // Confirms the booking (and tells the customer) through the InvoicePaid listener, as any payment does.
            $this->payments->recordReceivedPayment($booking->invoice, $staff, $settlement, $paymentNote, null, null, $paidOn);
        }

        $booking->refresh();
        if ($booking->status === BookingStatus::Confirmed && $booking->ends_at->isPast()) {
            $booking->update(['status' => BookingStatus::Completed]);
        }

        return $booking;
    }

    /**
     * @param  array<string, mixed>  $quote
     */
    private function spendPassCredits(array $quote): void
    {
        if (! $quote['pass']) {
            return;
        }
        $pass = CustomerPass::whereKey($quote['pass']->id)->lockForUpdate()->firstOrFail();
        abort_if($pass->creditsLeft() < $quote['pass_credits'], 422, 'Your pass no longer has enough credits for this booking.');
        $pass->increment('credits_used', $quote['pass_credits']);
    }

    /**
     * Saves a priced booking with its extras and seats.
     *
     * @param  array<string, mixed>  $quote
     * @param  array<string, mixed>  $attributes  status-specific fields: paid_via, hold_expires_at, notes, created_by
     */
    private function persist(Space $space, array $quote, User $customer, BookingStatus $status, array $attributes): Booking
    {
        $policy = $quote['space']->cancellationPolicy;
        $confirmed = $status === BookingStatus::Confirmed;

        $booking = Booking::create($attributes + [
            'user_id' => $customer->id,
            'space_id' => $space->id,
            'customer_pass_id' => $quote['pass']?->id,
            'space_package_id' => $quote['package']?->id,
            'package_name' => $quote['package']?->name,
            'space_game_id' => $quote['game']?->id,
            'game_name' => $quote['game']?->name,
            'status' => $status,
            'starts_at' => $quote['starts_at'],
            'ends_at' => $quote['ends_at'],
            'rate_unit' => $quote['rate_unit'],
            'quantity' => $quote['quantity'],
            'seats' => $quote['seats'],
            'subtotal' => $quote['subtotal'],
            'addons_total' => $quote['addons_total'],
            'discount' => $quote['discount'],
            'discount_label' => $quote['discount_label'],
            'total' => $quote['total'],
            'pass_credits_used' => $quote['pass_credits'],
            'check_in_code' => $confirmed ? Booking::newCheckInCode() : null,
            'confirmed_at' => $confirmed ? now() : null,
            'manage_token' => Str::random(40),
            'space_name' => $quote['space']->name,
            'location_name' => $quote['space']->location->name,
            'policy_snapshot' => $policy ? ['name' => $policy->name, 'rules' => $policy->rules, 'summary' => $policy->summary()] : null,
        ]);
        foreach ($quote['addons'] as $addon) {
            $booking->addons()->create($addon);
        }
        $this->seatPlanner->assign($booking, $quote['space'], $quote['seat_ids']);

        return $booking;
    }

    /**
     * The booking's invoice was paid (online or by an approved transfer). Usually this confirms
     * a live hold; if the hold had already run out, the slot is re-checked before confirming.
     */
    public function markPaid(Booking $booking): void
    {
        $booking->loadMissing(['invoice', 'user']);
        $gateway = $booking->invoice?->payments()->where('status', PaymentStatus::Success->value)->latest('id')->value('gateway');
        $paidVia = match (true) {
            $gateway === Payment::BANK_TRANSFER => 'bank_transfer',
            $gateway === Payment::DESK => 'desk',
            // A discount code covered the whole invoice, so no money changed hands.
            $gateway === null && $booking->invoice?->coupon_code !== null => 'coupon',
            default => 'online',
        };

        // What the customer actually paid, which is less than the booking total when a discount code was used.
        $paid = $booking->invoice ? max(0, $booking->invoice->amount_paid - $booking->invoice->amount_refunded) : $booking->total;

        $outcome = DB::transaction(function () use ($booking, $paidVia, $paid) {
            Space::whereKey($booking->space_id)->lockForUpdate()->first();
            $locked = Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();

            if ($locked->status === BookingStatus::Held) {
                $this->confirmLocked($locked, $paidVia);

                return 'confirmed';
            }

            if ($locked->status === BookingStatus::Expired) {
                $space = Space::with(['type', 'location'])->findOrFail($locked->space_id);
                if ($this->availability->hasRoom($space, CarbonImmutable::instance($locked->starts_at), CarbonImmutable::instance($locked->ends_at), $locked->seats, $locked->id, $locked->user_id)
                    && $this->seatPlanner->reclaim($locked, $space)) {
                    $this->confirmLocked($locked, $paidVia);

                    return 'confirmed';
                }

                // Paid too late and someone else took the slot: cancel with a full refund due.
                $locked->update([
                    'status' => BookingStatus::Cancelled,
                    'paid_via' => $paidVia,
                    'cancelled_at' => now(),
                    'cancel_reason' => 'Payment arrived after the hold ended and the time had been booked by someone else.',
                    'refund_amount' => $paid,
                ]);

                return 'clashed';
            }

            return null;
        });

        $booking->refresh()->load('user');
        if ($outcome === 'confirmed') {
            $this->announceConfirmed($booking);
        }
        if ($outcome === 'clashed') {
            Log::warning('Booking paid after its slot was taken', ['booking' => $booking->reference]);
            $this->refundAutomatically($booking, $paid, 'Booking could not be confirmed: slot taken after the hold ended.');
            $booking->user->notify(new BookingNotification(EmailTemplateKey::BookingCancelled, $booking, [
                'refund_amount' => $paid > 0 ? Money::format($paid) : 'No refund',
                'reason' => 'your payment arrived after the hold ended and the time had been booked by someone else',
            ]));
        }
    }

    /**
     * Staff accept a booking request. Free bookings confirm straight away; otherwise the customer
     * gets a day to pay.
     */
    public function approve(Booking $booking): Booking
    {
        abort_unless($booking->status === BookingStatus::PendingApproval, 422, 'Only bookings awaiting approval can be approved.');

        DB::transaction(function () use ($booking) {
            $locked = Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();
            if ($locked->total === 0) {
                $this->confirmLocked($locked, $locked->customer_pass_id ? 'pass' : 'free');

                return;
            }
            $locked->update(['status' => BookingStatus::Held, 'hold_expires_at' => now()->addHours(self::APPROVED_HOLD_HOURS)]);
            $locked->load('addons');
            $lines = [['label' => $locked->space_name.($locked->game_name ? " · {$locked->game_name}" : '').' · '.($locked->package_name ? "{$locked->package_name} package" : $locked->quantity.' '.str($locked->rate_unit)->plural($locked->quantity)), 'amount' => $locked->subtotal]];
            foreach ($locked->addons as $addon) {
                $lines[] = ['label' => $addon->name, 'amount' => $addon->total];
            }
            if ($locked->discount > 0) {
                $lines[] = ['label' => (string) $locked->discount_label, 'amount' => -$locked->discount];
            }
            $this->raiseInvoice($locked, $lines);
        });

        $booking->refresh()->load('user');
        if ($booking->status === BookingStatus::Confirmed) {
            $this->announceConfirmed($booking);
        } else {
            $booking->user->notify(new BookingNotification(EmailTemplateKey::BookingAwaitingPayment, $booking, [
                'hold_expires' => $booking->hold_expires_at->timezone((string) config('app.display_timezone'))->format('j M Y, g:ia'),
            ]));
        }

        return $booking;
    }

    /**
     * Cancels a booking. Customers get the refund their cancellation policy allows; staff choose
     * the refund percentage. Online payments are refunded automatically; anything else is left
     * as refund due for Finance.
     */
    public function cancel(Booking $booking, ?User $staff, string $reason, ?int $staffRefundPercent = null): Booking
    {
        abort_unless($booking->status->isCancellable(), 422, 'This booking can no longer be cancelled.');
        abort_if(! $staff && $booking->starts_at->isPast(), 422, 'This booking has already started. Please speak to the front desk.');

        $booking->loadMissing('invoice');
        $invoice = $booking->invoice;
        abort_if($invoice?->hasPendingTransfer(), 422, "We're still checking a bank transfer for this booking. Please contact us to cancel it.");

        $paid = $invoice ? max(0, $invoice->amount_paid - $invoice->amount_refunded) : 0;
        $percent = $staffRefundPercent ?? $this->policyRefundPercent($booking);
        $refund = intdiv($paid * $percent, 100);

        DB::transaction(function () use ($booking, $staff, $reason, $refund, $percent, $invoice) {
            $locked = Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();
            abort_unless($locked->status->isCancellable(), 422, 'This booking can no longer be cancelled.');

            $locked->update([
                'status' => BookingStatus::Cancelled,
                'cancelled_at' => now(),
                'cancelled_by' => $staff?->id,
                'cancel_reason' => $reason,
                'refund_amount' => $refund,
                'hold_expires_at' => null,
            ]);

            // Pass credits come back whenever the policy would refund something.
            if ($locked->customer_pass_id && $locked->pass_credits_used > 0 && $percent > 0) {
                CustomerPass::whereKey($locked->customer_pass_id)->lockForUpdate()->first()?->decrement('credits_used', $locked->pass_credits_used);
            }

            if ($invoice && $invoice->status === InvoiceStatus::Unpaid && $invoice->amount_paid === 0) {
                $invoice->update(['status' => InvoiceStatus::Void, 'voided_at' => now()]);
            }
        });

        $booking->refresh()->load('user');
        if ($refund > 0) {
            $this->refundAutomatically($booking, $refund, "Booking {$booking->reference} cancelled: {$reason}");
        }

        $booking->user->notify(new BookingNotification(EmailTemplateKey::BookingCancelled, $booking, [
            'refund_amount' => $refund > 0 ? Money::format($refund) : 'No refund',
            'reason' => $reason,
        ]));
        $this->waitlist->bookingReleased($booking);

        return $booking;
    }

    /**
     * Staff moving a booking to a new date or start time. The space, length, people and price stay
     * the same, so the invoice and any pass credits are untouched; the new time must be free (the
     * booking's own slot doesn't count against it) and its assigned seats must still be free.
     * Reminders and ending notices go out again for the new time.
     *
     * @param  array{date: string, start_time?: string|null}  $input
     */
    public function reschedule(Booking $booking, array $input, bool $notifyCustomer = true): Booking
    {
        abort_unless($booking->status->isCancellable(), 422, 'Only bookings that are awaiting payment, awaiting approval or confirmed can be moved. This one is '.mb_strtolower($booking->status->label()).'.');

        $booking->loadMissing(['space', 'user', 'assignedSeats']);
        $previous = BookingNotification::bookingVariables($booking);

        $quote = $this->quote($booking->space, [
            'date' => $input['date'],
            'start_time' => $input['start_time'] ?? null,
            'rate_unit' => $booking->rate_unit,
            'quantity' => (int) $booking->quantity,
            'seats' => (int) $booking->seats,
            'seat_ids' => $booking->assignedSeats->pluck('id')->all(),
            'package_id' => $booking->space_package_id,
            'game_id' => $booking->space_game_id,
            'staff' => true,
        ], $booking->user, $booking->id);

        if ($quote['starts_at']->equalTo($booking->starts_at) && $quote['ends_at']->equalTo($booking->ends_at)) {
            throw ValidationException::withMessages(['date' => 'That is the time it is already booked for.']);
        }

        DB::transaction(function () use ($booking, $quote) {
            $locked = Booking::whereKey($booking->id)->lockForUpdate()->firstOrFail();
            abort_unless($locked->status->isCancellable(), 422, 'This booking can no longer be moved.');

            $locked->update([
                'starts_at' => $quote['starts_at'],
                'ends_at' => $quote['ends_at'],
                'reminder_sent_at' => null,
                'ending_notice_sent_at' => null,
            ]);
        });

        $booking->refresh()->load(['user', 'space.location']);
        if ($notifyCustomer) {
            $booking->user->notify(new BookingNotification(EmailTemplateKey::BookingRescheduled, $booking, [
                'previous_time' => "{$previous['booking_date']}, {$previous['booking_time']}",
            ]));
        }

        return $booking;
    }

    /**
     * Refund percentage the booking's policy allows right now (100% for unpaid bookings).
     */
    public function policyRefundPercent(Booking $booking): int
    {
        $rules = collect($booking->policy_snapshot['rules'] ?? [])->sortByDesc('hours_before');
        if ($rules->isEmpty()) {
            return 0;
        }
        $hoursBefore = max(0, now()->diffInMinutes($booking->starts_at, false) / 60);

        foreach ($rules as $rule) {
            if ($hoursBefore >= $rule['hours_before']) {
                return (int) $rule['refund_percent'];
            }
        }

        return 0;
    }

    /**
     * Customers checking themselves in from the poster at reception may do so this many minutes
     * before their start. Staff at the desk can check people in up to two hours early.
     */
    public const SELF_CHECK_IN_MINUTES = 30;

    public function checkIn(Booking $booking, User $staff): Booking
    {
        $this->assertCanCheckIn($booking, 120);

        $booking->update(['status' => BookingStatus::CheckedIn, 'checked_in_at' => now(), 'checked_in_by' => $staff->id, 'checked_in_via' => 'desk']);

        return $booking;
    }

    /**
     * Front desk: a pass holder walked in without booking. Books them a desk for the rest of today
     * on that pass and checks them in. If they already booked today, that booking is checked in
     * instead (or reported as already checked in). Shared spaces (hot desks) are tried before private rooms.
     */
    public function checkInWithPass(CustomerPass $pass, User $staff): Booking
    {
        abort_unless($pass->status === CustomerPass::ACTIVE, 422, "{$pass->name} isn't active, so it can't be used yet.");
        abort_if($pass->ends_at?->isPast(), 422, "{$pass->name} ended on ".$pass->ends_at?->timezone((string) config('app.display_timezone'))->format('j M').'.');
        $customer = $pass->user()->firstOrFail();

        $spaces = Space::query()
            ->where('is_active', true)
            ->where('requires_approval', false)
            ->whereIn('space_type_id', $pass->space_type_ids ?? [])
            ->when($pass->location_id, fn ($query) => $query->where('location_id', $pass->location_id))
            ->whereHas('rates', fn ($rates) => $rates->where('unit', 'day')->where('is_active', true))
            ->with(['location', 'type'])
            ->orderBy('id')
            ->get()
            ->sortByDesc(fn (Space $space) => $space->isShared())
            ->values();
        abort_if($spaces->isEmpty(), 422, "{$pass->name} doesn't cover any space that can be booked by the day.");

        $booked = Booking::query()
            ->where('user_id', $customer->id)
            // Already checked in today: checkIn says so instead of spending another visit.
            ->whereIn('status', [BookingStatus::Confirmed->value, BookingStatus::CheckedIn->value])
            ->whereIn('space_id', $spaces->pluck('id'))
            ->where('starts_at', '<=', now()->addHours(2))
            ->where('ends_at', '>', now())
            ->orderBy('starts_at')
            ->first();
        if ($booked) {
            return $this->checkIn($booked, $staff);
        }

        $problem = null;
        foreach ($spaces as $space) {
            $local = now()->toImmutable()->setTimezone($this->availability->timezone($space))->startOfMinute();
            $local = $local->subMinutes($local->minute % Availability::SLOT_MINUTES);
            $opening = $this->availability->hoursFor($space, $local->startOfDay());
            $input = [
                'date' => $local->toDateString(),
                // Before opening the day starts at opening time; otherwise it starts now.
                'start_time' => $opening && $local->format('H:i') > $opening['opens'] ? $local->format('H:i') : null,
                'rate_unit' => 'day',
                'quantity' => 1,
                'seats' => 1,
                'use_pass' => true,
                'pass_id' => $pass->id,
                'walk_in' => true,
                'notes' => "Walk-in on {$pass->name}, checked in at the front desk by {$staff->name}.",
            ];

            try {
                $quote = $this->quote($space, $input, $customer);
            } catch (ValidationException $exception) {
                $problem = $exception;

                continue;
            }
            if (! $quote['pass']) {
                $left = $pass->creditsLeft();
                $problem = ValidationException::withMessages(['pass' => "{$pass->name} doesn't have enough left for today ({$left} ".($pass->credit_type === 'hours' ? 'hours' : 'visits').' left).']);

                continue;
            }

            return $this->checkIn($this->create($space, $input, $customer), $staff);
        }

        throw $problem;
    }

    /**
     * The customer checking themselves in at the location's self check-in link.
     */
    public function selfCheckIn(Booking $booking): Booking
    {
        $this->assertCanCheckIn($booking, self::SELF_CHECK_IN_MINUTES);

        $booking->update(['status' => BookingStatus::CheckedIn, 'checked_in_at' => now(), 'checked_in_by' => null, 'checked_in_via' => 'self']);

        return $booking;
    }

    private function assertCanCheckIn(Booking $booking, int $opensMinutesBefore): void
    {
        $timezone = (string) config('app.display_timezone');
        abort_if($booking->status === BookingStatus::CheckedIn, 422, 'Already checked in at '.$booking->checked_in_at?->timezone($timezone)->format('g:ia').'.');
        abort_unless($booking->status === BookingStatus::Confirmed, 422, 'Only confirmed bookings can be checked in. This one is '.mb_strtolower($booking->status->label()).'.');
        abort_if($booking->ends_at->isPast(), 422, 'This booking has already ended.');

        $window = $opensMinutesBefore === 120 ? 'two hours' : "{$opensMinutesBefore} minutes";
        abort_if($booking->starts_at->copy()->subMinutes($opensMinutesBefore)->isFuture(), 422, "Check-in opens {$window} before the booking starts (".$booking->starts_at->timezone($timezone)->format('j M, g:ia').').');
    }

    /**
     * Lets go of holds nobody paid for, so the time is free again. Holds with a bank transfer
     * waiting for review stay until Finance decides.
     */
    public function expireHolds(): int
    {
        $expired = 0;
        Booking::query()
            ->where('status', BookingStatus::Held->value)
            ->where('hold_expires_at', '<=', now())
            ->with('invoice')
            ->orderBy('id')
            ->chunkById(100, function ($bookings) use (&$expired) {
                foreach ($bookings as $booking) {
                    if ($booking->invoice?->hasPendingTransfer()) {
                        continue;
                    }
                    $booking->update(['status' => BookingStatus::Expired]);
                    if ($booking->invoice && $booking->invoice->status === InvoiceStatus::Unpaid && $booking->invoice->amount_paid === 0) {
                        $booking->invoice->update(['status' => InvoiceStatus::Void, 'voided_at' => now()]);
                    }
                    $this->waitlist->bookingReleased($booking);
                    $expired++;
                }
            });

        return $expired;
    }

    /**
     * Staff marking a booking nobody turned up for. The rest of its time is freed for others;
     * nothing is refunded and pass credits stay used. Without $staff it was marked automatically.
     */
    public function markNoShow(Booking $booking, ?User $staff): Booking
    {
        abort_unless($booking->status === BookingStatus::Confirmed, 422, 'Only confirmed bookings nobody checked in can be marked as a no-show. This one is '.mb_strtolower($booking->status->label()).'.');
        abort_if($booking->starts_at->isFuture(), 422, "This booking hasn't started yet. Cancel it instead.");

        $booking->update(['status' => BookingStatus::NoShow, 'no_show_at' => now(), 'no_show_by' => $staff?->id]);
        if ($booking->ends_at->isFuture()) {
            $this->waitlist->bookingReleased($booking, now());
        }

        return $booking;
    }

    /**
     * Bookings this short can be marked as no-shows automatically. Day, week and month bookings
     * never are: people on those often arrive late in the day or skip the front desk.
     */
    public const AUTO_NO_SHOW_MAX_HOURS = 12;

    /**
     * Whether a confirmed booking counts as a no-show under its location's grace period.
     */
    public static function isAutoNoShow(Booking $booking): bool
    {
        $grace = $booking->space?->location?->no_show_after_minutes;

        return $grace !== null
            && $booking->status === BookingStatus::Confirmed
            && $booking->starts_at->diffInMinutes($booking->ends_at, true) <= self::AUTO_NO_SHOW_MAX_HOURS * 60
            && $booking->starts_at->copy()->addMinutes($grace)->lessThanOrEqualTo(now());
    }

    /**
     * Marks short bookings as no-shows once their location's grace period has passed without a
     * check-in, so the space opens up again. Locations without a grace period are left alone.
     */
    public function markNoShows(): int
    {
        $marked = 0;
        Booking::query()
            ->where('status', BookingStatus::Confirmed->value)
            ->where('starts_at', '<=', now())
            ->where('starts_at', '>', now()->subDays(1))
            ->whereHas('space.location', fn ($locations) => $locations->whereNotNull('no_show_after_minutes'))
            ->with('space.location')
            ->orderBy('id')
            ->chunkById(100, function ($bookings) use (&$marked) {
                foreach ($bookings as $booking) {
                    if (self::isAutoNoShow($booking)) {
                        $this->markNoShow($booking, null);
                        $marked++;
                    }
                }
            });

        return $marked;
    }

    /**
     * Marks bookings that have ended as completed. At locations that track no-shows, a short
     * booking nobody checked in becomes a no-show instead.
     */
    public function completeEnded(): int
    {
        $completed = 0;
        Booking::query()
            ->whereIn('status', [BookingStatus::Confirmed->value, BookingStatus::CheckedIn->value])
            ->where('ends_at', '<=', now())
            ->with(['user', 'space.location'])
            ->orderBy('id')
            ->chunkById(100, function ($bookings) use (&$completed) {
                foreach ($bookings as $booking) {
                    if (self::isAutoNoShow($booking)) {
                        $booking->update(['status' => BookingStatus::NoShow, 'no_show_at' => now(), 'no_show_by' => null]);

                        continue;
                    }
                    $booking->update(['status' => BookingStatus::Completed]);
                    $completed++;
                    // Only sessions that ended recently get the "session ended" message, so a backlog never floods inboxes.
                    if ($booking->ends_at->greaterThan(now()->subHours(self::ENDED_NOTICE_WITHIN_HOURS))) {
                        $this->sendEndedNotice($booking);
                    }
                }
            });

        return $completed;
    }

    /**
     * Sessions only get the "session ended" message if they ended within this many hours.
     */
    public const ENDED_NOTICE_WITHIN_HOURS = 6;

    /**
     * How long before the end the "ending soon" message goes out, by the length of the session:
     * 15 minutes for up to 8 hours, an hour for up to a day, a day for up to 8 days, else 3 days.
     */
    public static function endingNoticeMinutes(Booking $booking): int
    {
        $minutes = $booking->starts_at->diffInMinutes($booking->ends_at, true);

        return match (true) {
            $minutes <= 8 * 60 => 15,
            $minutes <= 24 * 60 => 60,
            $minutes <= 8 * 24 * 60 => 24 * 60,
            default => 3 * 24 * 60,
        };
    }

    /**
     * Whether a session in progress is inside its "ending soon" window.
     */
    public static function isEndingSoon(Booking $booking): bool
    {
        return $booking->ends_at->isFuture() && $booking->ends_at->lessThanOrEqualTo(now()->addMinutes(self::endingNoticeMinutes($booking)));
    }

    /**
     * Tells customers their session is about to end (email, plus WhatsApp if they opted in). Once per booking.
     */
    public function sendEndingReminders(): int
    {
        $sent = 0;
        Booking::query()
            ->whereIn('status', [BookingStatus::Confirmed->value, BookingStatus::CheckedIn->value])
            ->whereNull('ending_notice_sent_at')
            ->where('starts_at', '<=', now())
            ->where('ends_at', '>', now())
            ->where('ends_at', '<=', now()->addDays(3))
            ->with(['user', 'space.location'])
            ->orderBy('id')
            ->chunkById(100, function ($bookings) use (&$sent) {
                foreach ($bookings as $booking) {
                    if (! self::isEndingSoon($booking)) {
                        continue;
                    }
                    $booking->update(['ending_notice_sent_at' => now()]);
                    $booking->user->notify(new BookingNotification(EmailTemplateKey::BookingEndingSoon, $booking, [
                        'time_left' => self::timeLeft($booking),
                        'end_time' => $this->endTime($booking),
                    ]));
                    $sent++;
                }
            });

        return $sent;
    }

    /**
     * Staff ending a session early from the session monitor. The rest of the time is freed up.
     */
    public function endEarly(Booking $booking, User $staff): Booking
    {
        abort_unless(in_array($booking->status, [BookingStatus::Confirmed, BookingStatus::CheckedIn], true), 422, 'Only sessions in progress can be ended.');
        abort_if($booking->starts_at->isFuture(), 422, "This session hasn't started yet. Cancel the booking instead.");

        $booking->update(['status' => BookingStatus::Completed, 'ended_early_at' => now(), 'ended_by' => $staff->id]);
        $this->sendEndedNotice($booking->load(['user', 'space.location']));
        // The rest of the session is free now; someone may be waiting for it.
        $this->waitlist->bookingReleased($booking, now());

        return $booking;
    }

    private function sendEndedNotice(Booking $booking): void
    {
        if ($booking->ended_notice_sent_at) {
            return;
        }
        $booking->update(['ended_notice_sent_at' => now()]);
        $booking->user->notify(new BookingNotification(EmailTemplateKey::BookingEnded, $booking, [
            'end_time' => $this->endTime($booking, $booking->ended_early_at),
        ]));
    }

    /**
     * "15 minutes", "1 hour", "3 days": time left until the end, rounded to the nearest sensible unit.
     */
    public static function timeLeft(Booking $booking): string
    {
        $minutes = max(1, (int) round(now()->diffInMinutes($booking->ends_at, true)));
        [$value, $unit] = match (true) {
            $minutes < 60 => [$minutes, 'minute'],
            $minutes < 24 * 60 => [(int) round($minutes / 60), 'hour'],
            default => [(int) round($minutes / (24 * 60)), 'day'],
        };

        return $value.' '.$unit.($value === 1 ? '' : 's');
    }

    /**
     * "5:00pm today", "5:00pm tomorrow" or "5:00pm, Tue 17 Nov", in the location's time.
     */
    private function endTime(Booking $booking, ?\DateTimeInterface $at = null): string
    {
        $timezone = $booking->space?->location?->timezone ?: (string) config('app.display_timezone');
        $end = CarbonImmutable::instance($at ?? $booking->ends_at)->setTimezone($timezone);
        $today = now()->setTimezone($timezone);

        return $end->format('g:ia').match (true) {
            $end->isSameDay($today) => ' today',
            $end->isSameDay($today->copy()->addDay()) => ' tomorrow',
            default => ', '.$end->format('D j M'),
        };
    }

    /**
     * Emails customers whose booking starts in the next day or so, once per booking.
     */
    public function sendReminders(): int
    {
        $sent = 0;
        Booking::query()
            ->where('status', BookingStatus::Confirmed->value)
            ->whereNull('reminder_sent_at')
            ->whereBetween('starts_at', [now()->addHours(12), now()->addHours(36)])
            ->with(['user', 'space.location'])
            ->orderBy('id')
            ->chunkById(100, function ($bookings) use (&$sent) {
                foreach ($bookings as $booking) {
                    $booking->user->notify(new BookingNotification(EmailTemplateKey::BookingReminder, $booking));
                    $booking->update(['reminder_sent_at' => now()]);
                    $sent++;
                }
            });

        return $sent;
    }

    /**
     * Credits a pass would need for this booking: visit passes count days, hour passes count
     * started hours. Week and month bookings can't use a pass.
     *
     * @return array{days: int, hours: int}|null
     */
    private function creditsNeeded(string $rateUnit, CarbonImmutable $startsAt, CarbonImmutable $endsAt, Space $space): ?array
    {
        if (! in_array($rateUnit, ['hour', 'day'], true)) {
            return null;
        }
        $timezone = $this->availability->timezone($space);
        $days = (int) $startsAt->setTimezone($timezone)->startOfDay()->diffInDays($endsAt->setTimezone($timezone)->subSecond()->startOfDay()) + 1;

        return ['days' => $days, 'hours' => (int) ceil($startsAt->diffInMinutes($endsAt, true) / 60)];
    }

    /**
     * @param  array{days: int, hours: int}  $credits
     */
    private function usablePass(User $customer, Space $space, CarbonImmutable $startsAt, CarbonImmutable $endsAt, array $credits, ?int $passId = null): ?CustomerPass
    {
        return $customer->passes()
            ->when($passId, fn ($query) => $query->whereKey($passId))
            ->where('status', CustomerPass::ACTIVE)
            ->where('ends_at', '>=', $endsAt)
            ->where('starts_at', '<=', $startsAt)
            ->orderBy('ends_at')
            ->get()
            ->first(fn (CustomerPass $pass) => $pass->covers($space, $startsAt, $endsAt) && $pass->creditsLeft() >= ($pass->credit_type === 'hours' ? $credits['hours'] : $credits['days']));
    }

    /**
     * @param  list<array{label: string, amount: int}>  $lines
     */
    private function raiseInvoice(Booking $booking, array $lines): Invoice
    {
        $items = collect($lines)->filter(fn (array $line) => $line['amount'] > 0)
            ->map(fn (array $line) => ['description' => $line['label'], 'quantity' => 1, 'unit_amount' => $line['amount']])->values()->all();
        $discount = -collect($lines)->filter(fn (array $line) => $line['amount'] < 0)->sum('amount');

        $invoice = $this->invoices->create($booking->user()->firstOrFail(), $items, now()->toDateString(), "For booking {$booking->reference}", null, notify: false);
        if ($discount > 0) {
            // Invoice lines can't be negative, so the discount reduces the total directly.
            $invoice->update(['total' => $invoice->subtotal - $discount, 'notes' => "For booking {$booking->reference}. Includes {$booking->discount_label}: -".Money::format($discount)]);
        }
        $invoice->source()->associate($booking)->save();
        $booking->update(['invoice_id' => $invoice->id]);

        return $invoice;
    }

    private function confirmLocked(Booking $booking, string $paidVia): void
    {
        $booking->update([
            'status' => BookingStatus::Confirmed,
            'paid_via' => $paidVia,
            'hold_expires_at' => null,
            'confirmed_at' => now(),
            'check_in_code' => $booking->check_in_code ?? Booking::newCheckInCode(),
        ]);
    }

    /**
     * The customer hears it's being reviewed; the team hears there's a request to approve.
     */
    private function announceRequest(Booking $booking): void
    {
        $booking->loadMissing(['user', 'space.location']);
        $booking->user->notify(new BookingNotification(EmailTemplateKey::BookingPendingApproval, $booking));

        StaffAlerts::send(StaffAlerts::recipients('bookings.manage'), new StaffAlertNotification(
            EmailTemplateKey::StaffBookingRequest,
            BookingNotification::bookingVariables($booking) + ['customer_name' => $booking->user->name, 'amount' => Money::format($booking->total)],
            FrontendLinks::adminBookingsNeedingAction(),
        ));
    }

    private function announceConfirmed(Booking $booking): void
    {
        $booking->loadMissing(['user', 'space.location']);
        $booking->user->notify(new BookingNotification(EmailTemplateKey::BookingConfirmed, $booking));
        if ($booking->user->isGuest()) {
            $booking->user->notify(new BookingNotification(EmailTemplateKey::GuestAccountInvite, $booking));
        }

        StaffAlerts::send(StaffAlerts::recipients('bookings.manage'), new StaffAlertNotification(
            EmailTemplateKey::StaffNewBooking,
            BookingNotification::bookingVariables($booking) + ['customer_name' => $booking->user->name, 'amount' => Money::format($booking->chargedAmount())],
            FrontendLinks::adminBooking((string) $booking->reference),
        ));
    }

    /**
     * Refunds an online payment through its gateway. Bank transfers, and gateway failures, are left
     * as "refund due" on the booking for Finance to pay back by hand.
     */
    private function refundAutomatically(Booking $booking, int $amount, string $reason): void
    {
        $payment = Payment::query()
            ->where('invoice_id', $booking->invoice_id)
            ->whereIn('status', [PaymentStatus::Success->value, PaymentStatus::PartiallyRefunded->value])
            ->latest('id')
            ->first();
        if (! $payment || ! $payment->isOnline()) {
            return;
        }

        try {
            $this->payments->refund($payment, min($amount, $payment->refundable()), $reason, 'gateway', null);
        } catch (HttpException $exception) {
            Log::warning('Automatic booking refund failed; left for Finance', ['booking' => $booking->reference, 'error' => $exception->getMessage()]);
        }
    }
}
