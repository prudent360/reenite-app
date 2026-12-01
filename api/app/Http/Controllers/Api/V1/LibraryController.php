<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Book;
use App\Models\BookLoan;
use App\Workspace\Library;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

/**
 * The public library shelf, and a customer's own requests and loans.
 */
class LibraryController extends Controller
{
    public function __construct(private Library $library) {}

    public function index(): JsonResponse
    {
        $books = Book::query()->active()->withCount('activeLoans')->orderBy('sort_order')->orderBy('title')->get();

        return response()->json([
            'data' => $books->map(fn (Book $book) => self::presentBook($book))->values(),
            'categories' => collect(Book::CATEGORIES)
                ->filter(fn (string $label, string $key) => $books->contains('category', $key))
                ->map(fn (string $label, string $key) => ['key' => $key, 'label' => $label])
                ->values(),
            'loan_days' => BookLoan::LOAN_DAYS,
            'max_active' => BookLoan::MAX_ACTIVE,
        ]);
    }

    public function loans(Request $request): JsonResponse
    {
        $loans = BookLoan::query()
            ->where('user_id', $request->user()->id)
            ->where(fn ($query) => $query->whereIn('status', BookLoan::ACTIVE)->orWhere('updated_at', '>=', now()->subDays(90)))
            ->with('book')
            ->latest()
            ->get();

        return response()->json(['data' => $loans->map(fn (BookLoan $loan) => self::presentLoan($loan))->values()]);
    }

    public function request(Request $request, Book $book): JsonResponse
    {
        $loan = $this->library->request($book, $request->user());

        return response()->json([
            'data' => self::presentLoan($loan->load('book')),
            'message' => "Requested. Pick up {$book->title} at the front desk.",
        ], 201);
    }

    public function cancel(Request $request, BookLoan $loan): JsonResponse
    {
        abort_unless($loan->user_id === $request->user()->id, 404);
        $this->library->cancel($loan);

        return response()->json(['data' => self::presentLoan($loan->load('book')), 'message' => 'Request cancelled.']);
    }

    /**
     * @return array<string, mixed>
     */
    public static function presentBook(Book $book): array
    {
        return [
            'id' => $book->id,
            'title' => $book->title,
            'author' => $book->author,
            'category' => $book->category,
            'category_label' => Book::CATEGORIES[$book->category] ?? $book->category,
            'description' => $book->description,
            'cover_url' => $book->cover_path ? Storage::disk('public')->url($book->cover_path) : null,
            'copies' => $book->copies,
            'available' => $book->available(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function presentLoan(BookLoan $loan): array
    {
        return [
            'id' => $loan->id,
            'status' => $loan->status,
            'book' => ['id' => $loan->book->id, 'title' => $loan->book->title, 'author' => $loan->book->author, 'cover_url' => $loan->book->cover_path ? Storage::disk('public')->url($loan->book->cover_path) : null],
            'requested_at' => $loan->created_at?->toIso8601String(),
            'collected_at' => $loan->collected_at?->toIso8601String(),
            'due_on' => $loan->due_on?->toDateString(),
            'overdue' => $loan->isOverdue(),
            'returned_at' => $loan->returned_at?->toIso8601String(),
        ];
    }
}
