<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\User;
use App\Support\CustomerMessenger;
use App\Workspace\BookingService;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/**
 * Actions on several bookings at once from the Bookings page: message the people who booked
 * (e.g. to thank them for visiting), check in, mark as no-shows, end sessions or cancel.
 * Bookings an action doesn't apply to are skipped and listed with the reason.
 */
class BookingBulkController extends Controller
{
    public const MAX = 100;

    public const ACTIONS = ['check_in', 'no_show', 'end', 'cancel'];

    public function __construct(private BookingService $bookings) {}

    /**
     * Messages everyone who made the selected bookings, once each, however many they made.
     */
    public function message(Request $request, CustomerMessenger $messenger): JsonResponse
    {
        $validated = $request->validate($this->idRules() + CustomerMessenger::rules());
        $userIds = Booking::query()->whereIn('id', $validated['ids'])->distinct()->pluck('user_id');
        $customers = User::query()->where('type', User::TYPE_CUSTOMER)->whereIn('id', $userIds)->get();

        return response()->json($messenger->send($customers, $validated['subject'], $validated['message'], $validated['channels']));
    }

    public function action(Request $request): JsonResponse
    {
        $validated = $request->validate($this->idRules() + [
            'action' => ['required', Rule::in(self::ACTIONS)],
            'reason' => ['required_if:action,cancel', 'nullable', 'string', 'max:500'],
            'refund_percent' => ['required_if:action,cancel', 'nullable', 'integer', Rule::in([0, 25, 50, 75, 100])],
        ]);
        $staff = $request->user();
        $done = 0;
        $skipped = [];

        foreach ($this->selected($validated['ids']) as $booking) {
            try {
                match ($validated['action']) {
                    'check_in' => $this->bookings->checkIn($booking, $staff),
                    'no_show' => $this->bookings->markNoShow($booking, $staff),
                    'end' => $this->bookings->endEarly($booking, $staff),
                    'cancel' => $this->bookings->cancel($booking, $staff, (string) $validated['reason'], (int) $validated['refund_percent']),
                };
                $done++;
            } catch (HttpException $exception) {
                $skipped[] = ['reference' => $booking->reference, 'reason' => $exception->getMessage()];
            } catch (ValidationException $exception) {
                $skipped[] = ['reference' => $booking->reference, 'reason' => collect($exception->errors())->flatten()->first() ?? 'It could not be changed.'];
            }
        }

        $verb = match ($validated['action']) {
            'check_in' => 'checked in',
            'no_show' => 'marked as no-shows',
            'end' => 'ended',
            'cancel' => 'cancelled',
        };
        $message = ($done === 1 ? '1 booking ' : "{$done} bookings ").($done === 1 && $validated['action'] === 'no_show' ? 'marked as a no-show' : $verb).'.';
        if ($skipped !== []) {
            $message .= ' '.(count($skipped) === 1 ? '1 was' : count($skipped).' were').' skipped: '
                .implode(' ', array_map(fn (array $skip) => "{$skip['reference']}: {$skip['reason']}", array_slice($skipped, 0, 3)))
                .(count($skipped) > 3 ? ' And '.(count($skipped) - 3).' more.' : '');
        }

        return response()->json(['done' => $done, 'skipped' => $skipped, 'message' => $message]);
    }

    /**
     * @return array<string, list<mixed>>
     */
    private function idRules(): array
    {
        return ['ids' => ['required', 'array', 'min:1', 'max:'.self::MAX], 'ids.*' => ['integer', 'distinct']];
    }

    /**
     * @param  list<int>  $ids
     * @return Collection<int, Booking>
     */
    private function selected(array $ids): Collection
    {
        return Booking::query()->with(['user', 'space.location', 'invoice'])->whereIn('id', $ids)->orderBy('starts_at')->get();
    }
}
