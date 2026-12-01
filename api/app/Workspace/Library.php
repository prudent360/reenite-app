<?php

namespace App\Workspace;

use App\Enums\EmailTemplateKey;
use App\Models\Book;
use App\Models\BookLoan;
use App\Models\User;
use App\Notifications\StaffAlertNotification;
use App\Support\FrontendLinks;
use App\Support\StaffAlerts;
use Illuminate\Support\Facades\DB;

/**
 * Borrowing books from the workspace library: customers request a book from their dashboard, the
 * front desk hands it over (collected) and takes it back (returned).
 */
class Library
{
    public function request(Book $book, User $customer): BookLoan
    {
        abort_unless($book->is_active, 404);

        $loan = DB::transaction(function () use ($book, $customer) {
            // Locks the book so two people can't take the last copy at once.
            $locked = Book::whereKey($book->id)->lockForUpdate()->firstOrFail();
            $mine = BookLoan::query()->where('user_id', $customer->id)->whereIn('status', BookLoan::ACTIVE);

            abort_if((clone $mine)->where('book_id', $book->id)->exists(), 422, 'You already have this book requested or borrowed.');
            abort_if((clone $mine)->count() >= BookLoan::MAX_ACTIVE, 422, 'You can borrow up to '.BookLoan::MAX_ACTIVE.' books at a time. Return one first.');
            abort_if($locked->available() < 1, 422, 'All copies are out at the moment. Please check back soon.');

            return BookLoan::create(['book_id' => $book->id, 'user_id' => $customer->id, 'status' => BookLoan::REQUESTED]);
        });

        StaffAlerts::send(StaffAlerts::recipients('bookings.checkin'), new StaffAlertNotification(
            EmailTemplateKey::StaffBookRequest,
            ['customer_name' => $customer->name, 'book_title' => $book->title, 'book_author' => $book->author],
            FrontendLinks::adminLibrary(),
        ));

        return $loan;
    }

    public function cancel(BookLoan $loan, ?User $staff = null): BookLoan
    {
        abort_unless($loan->status === BookLoan::REQUESTED, 422, 'Only a request that hasn\'t been collected can be cancelled.');
        $loan->update(['status' => BookLoan::CANCELLED, 'cancelled_at' => now(), 'handled_by' => $staff?->id]);

        return $loan;
    }

    public function collect(BookLoan $loan, User $staff, ?string $dueOn = null): BookLoan
    {
        abort_unless($loan->status === BookLoan::REQUESTED, 422, 'This book has already been handed over or the request was cancelled.');
        $loan->update([
            'status' => BookLoan::COLLECTED,
            'collected_at' => now(),
            'due_on' => $dueOn ?? now()->addDays(BookLoan::LOAN_DAYS)->toDateString(),
            'handled_by' => $staff->id,
        ]);

        return $loan;
    }

    public function return(BookLoan $loan, User $staff): BookLoan
    {
        abort_unless($loan->status === BookLoan::COLLECTED, 422, 'Only a book that was handed over can be returned.');
        $loan->update(['status' => BookLoan::RETURNED, 'returned_at' => now(), 'handled_by' => $staff->id]);

        return $loan;
    }
}
