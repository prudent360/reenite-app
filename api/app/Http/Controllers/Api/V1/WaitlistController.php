<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Space;
use App\Models\WaitlistEntry;
use App\Workspace\Availability;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\ValidationException;

/**
 * The customer's waitlist: join for a time that's fully booked, see what they're waiting for, leave.
 */
class WaitlistController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $entries = WaitlistEntry::query()
            ->where('user_id', $request->user()->id)
            ->active()
            ->with('space.location')
            ->orderBy('starts_at')
            ->get();

        return response()->json(['data' => $entries->map(fn (WaitlistEntry $entry) => $this->present($entry))->values()]);
    }

    public function store(Request $request, Availability $availability): JsonResponse
    {
        $validated = $request->validate([
            'space' => ['required', 'string', 'max:255'],
            'date' => ['required', 'date_format:Y-m-d'],
            'start_time' => ['required', 'date_format:H:i'],
            'end_time' => ['required', 'date_format:H:i', 'after:start_time'],
            'seats' => ['nullable', 'integer', 'min:1', 'max:1000'],
        ], ['end_time.after' => 'The end time must be after the start time.']);

        $space = Space::active()->where('slug', $validated['space'])->with(['location', 'type'])->firstOrFail();
        $timezone = $availability->timezone($space);
        $startsAt = CarbonImmutable::createFromFormat('Y-m-d H:i', "{$validated['date']} {$validated['start_time']}", $timezone)->utc();
        $endsAt = CarbonImmutable::createFromFormat('Y-m-d H:i', "{$validated['date']} {$validated['end_time']}", $timezone)->utc();
        $seats = (int) ($validated['seats'] ?? 1);

        if ($startsAt->isPast()) {
            throw ValidationException::withMessages(['start_time' => 'Choose a time that hasn\'t started yet.']);
        }
        abort_if($seats > $space->capacity, 422, "{$space->name} fits up to {$space->capacity} people.");
        abort_if($availability->hasRoom($space, $startsAt, $endsAt, $seats, null, $request->user()->id), 422, "{$space->name} is free then, so you can book it now.");

        $mine = WaitlistEntry::query()->where('user_id', $request->user()->id)->active();
        abort_if((clone $mine)->count() >= WaitlistEntry::MAX_PER_CUSTOMER, 422, 'You can wait for up to '.WaitlistEntry::MAX_PER_CUSTOMER.' times at once. Leave one first.');
        abort_if((clone $mine)->where('space_id', $space->id)->where('starts_at', $startsAt)->where('ends_at', $endsAt)->exists(), 422, "You're already on the waitlist for that time.");

        $entry = WaitlistEntry::create([
            'user_id' => $request->user()->id,
            'space_id' => $space->id,
            'starts_at' => $startsAt,
            'ends_at' => $endsAt,
            'seats' => $seats,
            'status' => WaitlistEntry::WAITING,
        ]);

        return response()->json([
            'data' => $this->present($entry->setRelation('space', $space)),
            'message' => "You're on the waitlist. We'll email you".($request->user()->phone ? ' and text you' : '').' if a spot opens up.',
        ], 201);
    }

    public function destroy(Request $request, WaitlistEntry $entry): Response
    {
        abort_unless($entry->user_id === $request->user()->id, 404);
        $entry->update(['status' => WaitlistEntry::CANCELLED]);

        return response()->noContent();
    }

    /**
     * @return array<string, mixed>
     */
    private function present(WaitlistEntry $entry): array
    {
        $timezone = $entry->space->location->timezone ?: (string) config('app.display_timezone');

        return [
            'id' => $entry->id,
            'space_name' => $entry->space->name,
            'space_slug' => $entry->space->slug,
            'location_name' => $entry->space->location->name,
            'starts_at' => $entry->starts_at->toIso8601String(),
            'ends_at' => $entry->ends_at->toIso8601String(),
            'date' => $entry->starts_at->timezone($timezone)->toDateString(),
            'seats' => $entry->seats,
            'status' => $entry->status,
            'notified_at' => $entry->notified_at?->toIso8601String(),
        ];
    }
}
