<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Models\Review;
use App\Models\Service;
use App\Models\Space;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Admin > Reviews: read every review, hide or show it on the website, and reply publicly.
 */
class ReviewController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'rating' => ['nullable', 'integer', 'between:1,5'],
            'status' => ['nullable', Rule::in(['published', 'hidden', 'unreplied'])],
            'about' => ['nullable', Rule::in(['spaces', 'services'])],
        ]);

        $reviews = Review::query()
            ->with(['user', 'reviewable', 'source'])
            ->when($validated['rating'] ?? null, fn (Builder $query, int $rating) => $query->where('rating', $rating))
            ->when(($validated['status'] ?? null) === 'published', fn (Builder $query) => $query->where('is_published', true))
            ->when(($validated['status'] ?? null) === 'hidden', fn (Builder $query) => $query->where('is_published', false))
            ->when(($validated['status'] ?? null) === 'unreplied', fn (Builder $query) => $query->whereNull('reply'))
            ->when($validated['about'] ?? null, fn (Builder $query, string $about) => $query->where('reviewable_type', $about === 'spaces' ? (new Space)->getMorphClass() : (new Service)->getMorphClass()))
            ->latest()
            ->paginate(25);

        $all = Review::query();

        return response()->json([
            'data' => collect($reviews->items())->map(fn (Review $review) => $this->present($review)),
            'meta' => [
                'current_page' => $reviews->currentPage(),
                'last_page' => $reviews->lastPage(),
                'total' => $reviews->total(),
                'average' => round((float) (clone $all)->avg('rating'), 1),
                'count' => (clone $all)->count(),
            ],
        ]);
    }

    public function update(Request $request, Review $review): JsonResponse
    {
        $validated = $request->validate([
            'is_published' => ['sometimes', 'boolean'],
            'reply' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        if (array_key_exists('is_published', $validated)) {
            $review->is_published = $validated['is_published'];
        }
        if (array_key_exists('reply', $validated)) {
            $reply = filled($validated['reply']) ? trim((string) $validated['reply']) : null;
            $review->forceFill(['reply' => $reply, 'replied_by' => $reply ? $request->user()->id : null, 'replied_at' => $reply ? now() : null]);
        }
        $review->save();

        return response()->json(['data' => $this->present($review->load(['user', 'reviewable', 'source'])), 'message' => 'Review updated.']);
    }

    /**
     * @return array<string, mixed>
     */
    private function present(Review $review): array
    {
        return [
            'id' => $review->id,
            'rating' => $review->rating,
            'comment' => $review->comment,
            'is_published' => $review->is_published,
            'reply' => $review->reply,
            'replied_at' => $review->replied_at?->toIso8601String(),
            'customer' => ['id' => $review->user_id, 'name' => $review->user?->name, 'public_name' => $review->publicName()],
            'about' => [
                'kind' => $review->reviewable instanceof Space ? 'space' : 'service',
                'name' => $review->reviewable?->name,
                'slug' => $review->reviewable?->slug,
            ],
            'source_reference' => $review->source?->reference,
            'created_at' => $review->created_at?->toIso8601String(),
        ];
    }
}
