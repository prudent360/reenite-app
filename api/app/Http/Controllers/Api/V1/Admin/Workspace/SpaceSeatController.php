<?php

namespace App\Http\Controllers\Api\V1\Admin\Workspace;

use App\Http\Controllers\Controller;
use App\Http\Resources\SpaceSeatResource;
use App\Models\Space;
use App\Models\SpaceSeat;
use App\Workspace\FloorPlan;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Named seats for shared spaces (hot desks). Customers pick from the active ones when booking.
 */
class SpaceSeatController extends Controller
{
    public function index(Space $space): AnonymousResourceCollection
    {
        return SpaceSeatResource::collection($space->seats()->withCount('bookings')->orderBy('sort_order')->orderBy('id')->get());
    }

    /**
     * Adds a run of numbered seats ("Desk" 1 to 20), carrying on from the highest number already used.
     */
    public function store(Request $request, Space $space): JsonResponse
    {
        $space->loadMissing('type');
        abort_unless($space->isShared(), 422, 'Seats can only be added to shared spaces such as hot desks.');

        $validated = $request->validate([
            'prefix' => ['required', 'string', 'max:30'],
            'count' => ['required', 'integer', 'min:1', 'max:200'],
            'zone' => ['nullable', 'string', 'max:60'],
        ]);

        $prefix = trim($validated['prefix']);
        $existing = $space->seats()->pluck('label');
        $highest = $existing
            ->map(fn (string $label) => preg_match('/^'.preg_quote($prefix, '/').'\s+(\d+)$/i', $label, $match) ? (int) $match[1] : 0)
            ->max() ?? 0;
        $order = (int) $space->seats()->max('sort_order');

        $created = DB::transaction(fn () => collect(range(1, $validated['count']))->map(fn (int $step) => $space->seats()->create([
            'label' => $prefix.' '.($highest + $step),
            'zone' => $validated['zone'] ?? null,
            'sort_order' => $order + $step,
        ])));

        return SpaceSeatResource::collection($created)->response()->setStatusCode(Response::HTTP_CREATED);
    }

    /**
     * Sets the space up with the workspace floor plan's 22 seats (A01 to C06). Seats it already
     * has with those names are kept and put in the right zone; other seats are left alone.
     */
    public function floorPlan(Space $space): JsonResponse
    {
        $space->loadMissing('type');
        abort_unless($space->isShared(), 422, 'Seats can only be added to shared spaces such as hot desks.');

        $existing = $space->seats()->get()->keyBy(fn (SpaceSeat $seat) => mb_strtoupper($seat->label));
        $order = 0;
        $added = 0;
        DB::transaction(function () use ($space, $existing, &$order, &$added) {
            foreach (FloorPlan::seats() as $label => $zone) {
                $order++;
                if ($seat = $existing->get($label)) {
                    $seat->update(['zone' => $zone, 'sort_order' => $order, 'is_active' => true]);
                } else {
                    $space->seats()->create(['label' => $label, 'zone' => $zone, 'sort_order' => $order]);
                    $added++;
                }
            }
        });

        $count = count(FloorPlan::seats());
        if ($space->capacity < $count) {
            $space->update(['capacity' => $count]);
        }

        return response()->json([
            'data' => SpaceSeatResource::collection($space->seats()->withCount('bookings')->orderBy('sort_order')->orderBy('id')->get()),
            'message' => $added > 0 ? "Floor plan set up: {$added} seats added." : 'Floor plan seats are up to date.',
        ]);
    }

    public function update(Request $request, Space $space, SpaceSeat $seat): SpaceSeatResource
    {
        $validated = $request->validate([
            'label' => ['sometimes', 'required', 'string', 'max:40', Rule::unique('space_seats', 'label')->where('space_id', $space->id)->ignore($seat->id)],
            'zone' => ['sometimes', 'nullable', 'string', 'max:60'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:100000'],
        ], ['label.unique' => 'Another seat in this space already has that name.']);

        $seat->update($validated);

        return new SpaceSeatResource($seat->loadCount('bookings'));
    }

    /**
     * Seats that have been booked are kept for the booking history; switch them off instead.
     */
    public function destroy(Space $space, SpaceSeat $seat): Response
    {
        if ($seat->bookings()->exists()) {
            throw ValidationException::withMessages(['seat' => "{$seat->label} has bookings, so it can't be deleted. Switch it off instead."]);
        }
        $seat->delete();

        return response()->noContent();
    }
}
