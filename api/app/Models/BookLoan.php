<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One borrowing of a book: requested from the dashboard, collected at the front desk, returned.
 */
#[Fillable(['book_id', 'user_id', 'status', 'collected_at', 'due_on', 'returned_at', 'cancelled_at', 'handled_by'])]
class BookLoan extends Model
{
    public const REQUESTED = 'requested';

    public const COLLECTED = 'collected';

    public const RETURNED = 'returned';

    public const CANCELLED = 'cancelled';

    /** Statuses that keep a copy off the shelf. */
    public const ACTIVE = [self::REQUESTED, self::COLLECTED];

    /** How long a book can be kept once collected. */
    public const LOAN_DAYS = 14;

    /** Books one person can have requested or out at once. */
    public const MAX_ACTIVE = 2;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'collected_at' => 'datetime',
            'due_on' => 'date',
            'returned_at' => 'datetime',
            'cancelled_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Book, $this>
     */
    public function book(): BelongsTo
    {
        return $this->belongsTo(Book::class);
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function isOverdue(): bool
    {
        return $this->status === self::COLLECTED && $this->due_on !== null && $this->due_on->endOfDay()->isPast();
    }
}
