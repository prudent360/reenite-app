<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\BookingStatus;
use App\Enums\OrderStatus;
use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Order;
use App\Models\Review;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Customers rate a finished booking (the space) or a completed order (the service).
 */
class ReviewController extends Controller
{
    /**
     * Recently finished bookings and orders, with the review already left (if any).
     */
    public function prompts(Request $request): JsonResponse
    {
        $user = $request->user();
        $since = now()->subDays(Review::OPEN_DAYS);

        $bookings = Booking::query()
            ->where('user_id', $user->id)
            ->where('status', BookingStatus::Completed->value)
            ->where('ends_at', '>=', $since)
            ->latest('ends_at')
            ->limit(20)
            ->get();
        $orders = Order::query()
            ->where('user_id', $user->id)
            ->where('status', OrderStatus::Completed->value)
            ->where('completed_at', '>=', $since)
            ->with('service')
            ->latest('completed_at')
            ->limit(20)
            ->get();

        $reviews = Review::query()->where('user_id', $user->id)->get()->keyBy(fn (Review $review) => $review->source_type.':'.$review->source_id);

        $items = collect()
            ->concat($bookings->map(fn (Booking $booking) => [
                'kind' => 'booking',
                'reference' => $booking->reference,
                'title' => $booking->space_name,
                'subtitle' => $booking->location_name,
                'finished_at' => $booking->ends_at->toIso8601String(),
                'review' => $this->presentOwn($reviews->get($booking->getMorphClass().':'.$booking->id)),
            ]))
            ->concat($orders->map(fn (Order $order) => [
                'kind' => 'order',
                'reference' => $order->reference,
                'title' => $order->service?->name ?? 'Service order',
                'subtitle' => $order->reference,
                'finished_at' => $order->completed_at?->toIso8601String(),
                'review' => $this->presentOwn($reviews->get($order->getMorphClass().':'.$order->id)),
            ]))
            ->sortByDesc('finished_at')
            ->values();

        return response()->json(['data' => $items]);
    }

    /**
     * Leaves a review, or changes the one already left for that booking or order.
     */
    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'kind' => ['required', Rule::in(['booking', 'order'])],
            'reference' => ['required', 'string', 'max:40'],
            'rating' => ['required', 'integer', 'between:1,5'],
            'comment' => ['nullable', 'string', 'max:2000'],
        ], ['rating.required' => 'Choose a star rating.']);

        [$source, $reviewable] = $this->sourceFor($request->user(), $validated['kind'], $validated['reference']);

        $review = Review::query()->firstOrNew(['source_type' => $source->getMorphClass(), 'source_id' => $source->getKey()]);
        $isNew = ! $review->exists;
        $review->fill([
            'user_id' => $request->user()->id,
            'reviewable_type' => $reviewable->getMorphClass(),
            'reviewable_id' => $reviewable->getKey(),
            'rating' => $validated['rating'],
            'comment' => filled($validated['comment'] ?? null) ? trim($validated['comment']) : null,
        ]);
        if ($isNew) {
            $review->is_published = true;
        }
        $review->save();

        return response()->json([
            'data' => $this->presentOwn($review),
            'message' => $isNew ? 'Thank you for your review!' : 'Your review is updated.',
        ], $isNew ? 201 : 200);
    }

    /**
     * @return array{0: Booking|Order, 1: Model}
     */
    private function sourceFor(User $user, string $kind, string $reference): array
    {
        $since = now()->subDays(Review::OPEN_DAYS);

        if ($kind === 'booking') {
            $booking = Booking::query()->where('user_id', $user->id)->where('reference', $reference)->with('space')->first();
            abort_unless($booking, 404);
            abort_unless($booking->status === BookingStatus::Completed, 422, 'You can review a booking once it has finished.');
            abort_if($booking->ends_at->lessThan($since), 422, 'Reviews close '.Review::OPEN_DAYS.' days after a booking.');

            return [$booking, $booking->space];
        }

        $order = Order::query()->where('user_id', $user->id)->where('reference', $reference)->with('service')->first();
        abort_unless($order && $order->service, 404);
        abort_unless($order->status === OrderStatus::Completed, 422, 'You can review an order once it is complete.');
        abort_if($order->completed_at?->lessThan($since), 422, 'Reviews close '.Review::OPEN_DAYS.' days after an order is completed.');

        return [$order, $order->service];
    }

    /**
     * @return array<string, mixed>|null
     */
    private function presentOwn(?Review $review): ?array
    {
        return $review ? [
            'id' => $review->id,
            'rating' => $review->rating,
            'comment' => $review->comment,
            'is_published' => $review->is_published,
            'reply' => $review->reply,
        ] : null;
    }
}
