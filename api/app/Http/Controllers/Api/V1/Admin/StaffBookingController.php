<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\BookingResource;
use App\Models\Addon;
use App\Models\Space;
use App\Models\SpaceGame;
use App\Models\SpacePackage;
use App\Models\SpaceRate;
use App\Models\User;
use App\Workspace\BookingService;
use App\Workspace\GuestCustomers;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Staff adding a booking for a customer: someone at the desk or on the phone, or a visit that
 * already happened. Priced like any booking, but the time may be in the past and staff say how
 * it was settled.
 */
class StaffBookingController extends Controller
{
    public const SETTLEMENTS = ['pending', 'cash', 'pos', 'bank_transfer', 'complimentary'];

    public function __construct(private BookingService $bookings) {}

    /**
     * The spaces staff can book, with their rates and extras.
     */
    public function options(): JsonResponse
    {
        $spaces = Space::active()
            ->whereHas('location', fn ($query) => $query->where('is_active', true))
            ->whereHas('type', fn ($query) => $query->where('is_active', true))
            ->with(['location', 'type', 'rates' => fn ($query) => $query->where('is_active', true), 'addons' => fn ($query) => $query->where('is_active', true), 'packages' => fn ($query) => $query->where('is_active', true), 'games' => fn ($query) => $query->where('is_active', true)])
            ->orderBy('location_id')
            ->orderBy('name')
            ->get();

        return response()->json(['data' => [
            'spaces' => $spaces->filter(fn (Space $space) => $space->rates->isNotEmpty() || $space->packages->isNotEmpty() || $space->games->isNotEmpty())->map(fn (Space $space) => [
                'id' => $space->id,
                'slug' => $space->slug,
                'name' => $space->name,
                'location_name' => $space->location->name,
                'capacity' => $space->capacity,
                'shared' => $space->isShared(),
                'rates' => $space->rates->map(fn (SpaceRate $rate) => ['unit' => $rate->unit, 'price' => $rate->price])->values(),
                // When there are packages, the space is booked by package instead of its rates.
                'packages' => $space->packages->map(fn (SpacePackage $package) => [
                    'id' => $package->id,
                    'name' => $package->name,
                    'price' => $package->price,
                    'duration_minutes' => $package->duration_minutes,
                    'duration_label' => $package->durationLabel(),
                ])->values(),
                // When there are games, the space is booked by the hour at the chosen game's price.
                'games' => $space->games->map(fn (SpaceGame $game) => ['id' => $game->id, 'name' => $game->name, 'price' => $game->price])->values(),
                'addons' => $space->addons->map(fn (Addon $addon) => [
                    'id' => $addon->id,
                    'name' => $addon->name,
                    'price' => $addon->price,
                    'charge_type' => $addon->charge_type,
                    'max_quantity' => $addon->max_quantity,
                ])->values(),
            ])->values(),
            'today' => now()->timezone((string) config('app.display_timezone'))->toDateString(),
        ]]);
    }

    /**
     * Prices the booking for the chosen customer (their membership discount and pass count).
     */
    public function quote(Request $request): JsonResponse
    {
        $validated = $request->validate($this->bookingRules() + ['customer_id' => ['nullable', 'integer']]);
        $customer = isset($validated['customer_id']) ? $this->existingCustomer((int) $validated['customer_id']) : null;

        $quote = $this->bookings->quote($this->findSpace($validated['space']), ['staff' => true] + $validated, $customer);

        return response()->json(['data' => [
            'starts_at' => $quote['starts_at']->toIso8601String(),
            'ends_at' => $quote['ends_at']->toIso8601String(),
            'lines' => $quote['lines'],
            'subtotal' => $quote['subtotal'],
            'addons_total' => $quote['addons_total'],
            'discount' => $quote['discount'],
            'discount_label' => $quote['discount_label'],
            'total' => $quote['total'],
            'eligible_pass' => $quote['eligible_pass'],
            'started' => $quote['starts_at']->isPast(),
            'ended' => $quote['ends_at']->isPast(),
        ]]);
    }

    public function store(Request $request, GuestCustomers $guests): JsonResponse
    {
        $validated = $request->validate($this->bookingRules() + [
            'customer_id' => ['required_without:customer', 'nullable', 'integer'],
            'customer' => ['required_without:customer_id', 'nullable', 'array'],
            'customer.name' => ['required_with:customer', 'string', 'max:120'],
            'customer.email' => ['required_with:customer', 'string', 'email', 'max:255'],
            'customer.phone' => ['nullable', 'string', 'max:20', 'regex:/^\+?[0-9\s-]{7,20}$/'],
            'settlement' => ['required', Rule::in(self::SETTLEMENTS)],
            'notify_customer' => ['required', 'boolean'],
            'payment_note' => ['nullable', 'string', 'max:255'],
            'paid_on' => ['nullable', 'date_format:Y-m-d', 'before_or_equal:today'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ], [
            'customer_id.required_without' => 'Choose the customer, or add their details.',
            'customer.name.required_with' => 'Enter the customer\'s name.',
            'customer.email.required_with' => 'Enter the customer\'s email.',
            'customer.phone.regex' => 'Enter a valid phone number.',
            'settlement.required' => 'Choose how this booking is paid.',
        ]);

        $customer = isset($validated['customer_id'])
            ? $this->existingCustomer((int) $validated['customer_id'])
            : $this->newCustomer($guests, $validated['customer']);

        $booking = $this->bookings->createForCustomer(
            $this->findSpace($validated['space']),
            $validated,
            $customer,
            $request->user(),
            $validated['settlement'],
            (bool) $validated['notify_customer'],
            $validated['payment_note'] ?? null,
            $validated['paid_on'] ?? null,
        );

        return (new BookingResource($booking->load(['user', 'space.location', 'addons', 'assignedSeats', 'invoice.payments', 'createdBy'])))
            ->response()
            ->setStatusCode(Response::HTTP_CREATED);
    }

    private function existingCustomer(int $id): User
    {
        $customer = User::query()->where('type', User::TYPE_CUSTOMER)->find($id);
        if (! $customer) {
            throw ValidationException::withMessages(['customer_id' => 'Choose a customer from the list.']);
        }
        if ($customer->status === User::STATUS_SUSPENDED) {
            throw ValidationException::withMessages(['customer_id' => "{$customer->name}'s account is suspended. Reactivate it before booking for them."]);
        }

        return $customer;
    }

    /**
     * Someone without an account gets a guest record, as when they book on the site themselves.
     *
     * @param  array{name: string, email: string, phone?: string|null}  $details
     */
    private function newCustomer(GuestCustomers $guests, array $details): User
    {
        $taken = User::query()->where('email', mb_strtolower(trim($details['email'])))->where('status', '!=', User::STATUS_GUEST)->exists();
        if ($taken) {
            throw ValidationException::withMessages(['customer.email' => 'There is already an account with this email. Search for the customer instead.']);
        }

        return $guests->resolve($details);
    }

    /**
     * @return array<string, list<mixed>>
     */
    private function bookingRules(): array
    {
        return [
            'space' => ['required', 'string', 'max:120'],
            'date' => ['required', 'date_format:Y-m-d'],
            'start_time' => ['nullable', 'date_format:H:i'],
            'rate_unit' => ['required', 'string', Rule::in([...SpaceRate::UNITS, SpaceRate::PACKAGE])],
            // Required by spaces that are booked by package (checked when pricing).
            'package_id' => ['nullable', 'integer'],
            // Required by spaces with games (checked when pricing).
            'game_id' => ['nullable', 'integer'],
            'quantity' => ['required', 'integer', 'min:1', 'max:90'],
            'seats' => ['required', 'integer', 'min:1', 'max:1000'],
            'addons' => ['nullable', 'array', 'max:20'],
            'addons.*.id' => ['required', 'integer'],
            'addons.*.quantity' => ['required', 'integer', 'min:0', 'max:100'],
            'use_pass' => ['nullable', 'boolean'],
        ];
    }

    private function findSpace(string $slug): Space
    {
        return Space::active()
            ->where('slug', $slug)
            ->whereHas('location', fn ($query) => $query->where('is_active', true))
            ->with(['location', 'type', 'cancellationPolicy', 'rates', 'addons'])
            ->firstOrFail();
    }
}
