<?php

namespace App\Http\Controllers\Api\V1\Admin\Workspace;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\SeatHold;
use App\Models\Space;
use App\Models\SpaceSeat;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Admin > Workspace > Reserved seats: staff hold a seat for a customer (their usual desk) for a run
 * of days, or until removed. Everyone else sees it as reserved; the customer can still book it.
 */
class SeatHoldController extends Controller
{
    /**
     * Shared spaces with named seats, and the chosen one's seats and current reservations.
     */
    public function index(Request $request): JsonResponse
    {
        $spaces = Space::query()->whereHas('seats', fn ($seats) => $seats->where('is_active', true))->with('location')->orderBy('name')->get();
        $space = $spaces->firstWhere('id', (int) $request->query('space')) ?? $spaces->first();

        $seats = $space ? $space->seats()->where('is_active', true)->orderBy('sort_order')->orderBy('id')->get() : collect();
        $holds = $space
            ? SeatHold::query()->current()->whereIn('space_seat_id', $seats->pluck('id'))->with(['seat', 'user', 'creator'])->orderBy('starts_at')->get()
            : collect();
        $heldNow = $holds->filter(fn (SeatHold $hold) => $hold->starts_at->isPast())->pluck('space_seat_id');

        return response()->json(['data' => [
            'spaces' => $spaces->map(fn (Space $item) => ['id' => $item->id, 'name' => $item->name, 'location_name' => $item->location->name])->values(),
            'space_id' => $space?->id,
            'seats' => $seats->map(fn (SpaceSeat $seat) => [
                'id' => $seat->id,
                'label' => $seat->label,
                'zone' => $seat->zone,
                // On the plan, seats with a reservation show as reserved; everything else as free.
                'available' => ! $holds->contains('space_seat_id', $seat->id),
                'status' => $holds->contains('space_seat_id', $seat->id) ? 'reserved' : 'available',
            ])->values(),
            'holds' => $holds->map(fn (SeatHold $hold) => $this->present($hold, $space))->values(),
            'held_now' => $heldNow->values(),
        ]]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'seat_id' => ['required', 'integer', Rule::exists('space_seats', 'id')->where('is_active', true)],
            'user_id' => ['nullable', 'integer', Rule::exists('users', 'id')->where('type', User::TYPE_CUSTOMER)],
            'note' => ['nullable', 'string', 'max:255', 'required_without:user_id'],
            'starts_on' => ['required', 'date', 'after_or_equal:today'],
            'ends_on' => ['nullable', 'date', 'after_or_equal:starts_on'],
        ], [
            'note.required_without' => 'Choose a customer, or add a note saying who or what the seat is reserved for.',
            'starts_on.after_or_equal' => 'Reservations start today or later.',
        ]);

        $seat = SpaceSeat::query()->with('space.location')->findOrFail($validated['seat_id']);
        $timezone = $seat->space->location->timezone ?: (string) config('app.display_timezone');
        $startsAt = CarbonImmutable::parse($validated['starts_on'], $timezone)->startOfDay()->utc();
        $endsAt = isset($validated['ends_on']) ? CarbonImmutable::parse($validated['ends_on'], $timezone)->addDay()->startOfDay()->utc() : null;
        // Today's reservation starts now, so time already past doesn't count against bookings.
        if ($startsAt->isPast()) {
            $startsAt = now()->toImmutable();
        }

        $this->assertFree($seat, $startsAt, $endsAt, $validated['user_id'] ?? null);

        $hold = SeatHold::create([
            'space_seat_id' => $seat->id,
            'user_id' => $validated['user_id'] ?? null,
            'note' => $validated['note'] ?? null,
            'starts_at' => $startsAt,
            'ends_at' => $endsAt,
            'created_by' => $request->user()->id,
        ]);

        $who = $hold->user?->name ?? $hold->note;

        return response()->json([
            'data' => $this->present($hold->load(['seat', 'user', 'creator']), $seat->space),
            'message' => "{$seat->label} is reserved for {$who}.",
        ], 201);
    }

    /**
     * Ends a reservation. One already under way stops now; one still to come is removed.
     */
    public function destroy(SeatHold $hold): JsonResponse
    {
        if ($hold->starts_at->isFuture()) {
            $hold->delete();
        } else {
            $hold->update(['ends_at' => now()]);
        }

        return response()->json(['message' => 'Reservation removed. The seat is free to book again.']);
    }

    /**
     * Refuses a reservation that clashes with another one, or with someone else's booking.
     */
    private function assertFree(SpaceSeat $seat, CarbonImmutable $startsAt, ?CarbonImmutable $endsAt, ?int $userId): void
    {
        $until = $endsAt ?? $startsAt->addYears(10);

        $other = SeatHold::query()->where('space_seat_id', $seat->id)->overlapping($startsAt, $until)->with('user')->first();
        if ($other) {
            throw ValidationException::withMessages(['seat_id' => "{$seat->label} is already reserved for ".($other->user?->name ?? $other->note).' then. Remove that reservation first.']);
        }

        $booking = Booking::query()
            ->whereHas('assignedSeats', fn ($seats) => $seats->whereKey($seat->id))
            ->occupying()
            ->overlapping($startsAt, $until)
            ->when($userId, fn ($query) => $query->where('user_id', '!=', $userId))
            ->with('user')
            ->orderBy('starts_at')
            ->first();
        if ($booking) {
            $timezone = $seat->space->location->timezone ?: (string) config('app.display_timezone');
            throw ValidationException::withMessages(['seat_id' => "{$booking->user?->name} has {$seat->label} booked on ".$booking->starts_at->timezone($timezone)->format('D j M').' ('.$booking->reference.'). Move that booking to another seat first, or reserve from a later date.']);
        }
    }

    /**
     * @return array<string, mixed>
     */
    private function present(SeatHold $hold, ?Space $space): array
    {
        $timezone = $space?->location?->timezone ?: (string) config('app.display_timezone');

        return [
            'id' => $hold->id,
            'seat' => ['id' => $hold->seat->id, 'label' => $hold->seat->label, 'zone' => $hold->seat->zone],
            'customer' => $hold->user ? ['id' => $hold->user->id, 'name' => $hold->user->name, 'email' => $hold->user->email] : null,
            'note' => $hold->note,
            'starts_on' => $hold->starts_at->timezone($timezone)->toDateString(),
            // The last day it covers (stored as the start of the next day).
            'ends_on' => $hold->ends_at?->timezone($timezone)->subSecond()->toDateString(),
            'active' => $hold->starts_at->isPast(),
            'created_by' => $hold->creator?->name,
        ];
    }
}
