<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Api\V1\LibraryController as PublicLibrary;
use App\Http\Controllers\Controller;
use App\Models\Book;
use App\Models\BookLoan;
use App\Uploads\UploadLimit;
use App\Workspace\Library;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;

/**
 * Admin > Library: the books on the shelf (workspace managers), and requests and loans (front desk).
 */
class LibraryController extends Controller
{
    public function __construct(private Library $library) {}

    /* ---------- Books ---------- */

    public function books(): JsonResponse
    {
        $books = Book::query()->withCount('activeLoans')->orderBy('sort_order')->orderBy('title')->get();

        return response()->json(['data' => $books->map(fn (Book $book) => PublicLibrary::presentBook($book) + ['is_active' => $book->is_active, 'sort_order' => $book->sort_order])->values()]);
    }

    public function storeBook(Request $request): JsonResponse
    {
        $book = Book::create($this->validateBook($request));

        return response()->json(['data' => PublicLibrary::presentBook($book->loadCount('activeLoans')), 'message' => "{$book->title} added to the library."], 201);
    }

    public function updateBook(Request $request, Book $book): JsonResponse
    {
        $book->update($this->validateBook($request));

        return response()->json(['data' => PublicLibrary::presentBook($book->loadCount('activeLoans')), 'message' => 'Book saved.']);
    }

    public function cover(Request $request, Book $book): JsonResponse
    {
        $request->validate(
            ['cover' => ['required', 'image', 'mimes:jpg,jpeg,png,webp', UploadLimit::rule()]],
            ['cover.max' => UploadLimit::message('The photo')],
        );

        $old = $book->cover_path;
        $book->forceFill(['cover_path' => $request->file('cover')->store('library', 'public')])->save();
        if ($old) {
            Storage::disk('public')->delete($old);
        }

        return response()->json(['data' => PublicLibrary::presentBook($book->loadCount('activeLoans')), 'message' => 'Cover updated.']);
    }

    /**
     * Removes a book. One that has been borrowed is hidden instead, so its loan history stays.
     */
    public function destroyBook(Book $book): JsonResponse
    {
        abort_if($book->activeLoans()->exists(), 422, 'This book is requested or out on loan. Mark it returned first.');

        if ($book->loans()->exists()) {
            $book->update(['is_active' => false]);

            return response()->json(['message' => "{$book->title} is hidden from the library. Its loan history is kept."]);
        }

        if ($book->cover_path) {
            Storage::disk('public')->delete($book->cover_path);
        }
        $book->delete();

        return response()->json(['message' => 'Book removed.']);
    }

    /* ---------- Loans ---------- */

    public function loans(Request $request): JsonResponse
    {
        $validated = $request->validate(['status' => ['nullable', Rule::in(['requested', 'out', 'overdue', 'history'])]]);
        $status = $validated['status'] ?? 'requested';

        $loans = BookLoan::query()
            ->with(['book', 'user'])
            ->when($status === 'requested', fn (Builder $query) => $query->where('status', BookLoan::REQUESTED)->oldest())
            ->when($status === 'out', fn (Builder $query) => $query->where('status', BookLoan::COLLECTED)->orderBy('due_on'))
            ->when($status === 'overdue', fn (Builder $query) => $query->where('status', BookLoan::COLLECTED)->whereDate('due_on', '<', now()->toDateString())->orderBy('due_on'))
            ->when($status === 'history', fn (Builder $query) => $query->whereIn('status', [BookLoan::RETURNED, BookLoan::CANCELLED])->latest('updated_at'))
            ->limit(100)
            ->get();

        return response()->json([
            'data' => $loans->map(fn (BookLoan $loan) => PublicLibrary::presentLoan($loan) + ['customer' => ['id' => $loan->user->id, 'name' => $loan->user->name, 'phone' => $loan->user->phone]])->values(),
            'counts' => [
                'requested' => BookLoan::query()->where('status', BookLoan::REQUESTED)->count(),
                'out' => BookLoan::query()->where('status', BookLoan::COLLECTED)->count(),
                'overdue' => BookLoan::query()->where('status', BookLoan::COLLECTED)->whereDate('due_on', '<', now()->toDateString())->count(),
            ],
        ]);
    }

    public function collect(Request $request, BookLoan $loan): JsonResponse
    {
        $validated = $request->validate(['due_on' => ['nullable', 'date', 'after_or_equal:today']]);
        $this->library->collect($loan, $request->user(), $validated['due_on'] ?? null);

        return response()->json(['message' => "Handed over. Due back {$loan->due_on->format('j M')}."]);
    }

    public function return(Request $request, BookLoan $loan): JsonResponse
    {
        $this->library->return($loan, $request->user());

        return response()->json(['message' => 'Marked as returned.']);
    }

    public function cancel(Request $request, BookLoan $loan): JsonResponse
    {
        $this->library->cancel($loan, $request->user());

        return response()->json(['message' => 'Request cancelled.']);
    }

    /**
     * @return array<string, mixed>
     */
    private function validateBook(Request $request): array
    {
        return $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'author' => ['required', 'string', 'max:255'],
            'category' => ['required', Rule::in(array_keys(Book::CATEGORIES))],
            'description' => ['nullable', 'string', 'max:2000'],
            'copies' => ['required', 'integer', 'min:1', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:100000'],
        ]);
    }
}
