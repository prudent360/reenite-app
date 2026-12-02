<?php

namespace App\Models;

use App\Enums\ScholarshipStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * The history of an application: when it was submitted, each status change (with the message the
 * applicant was sent), and staff notes, which applicants never see.
 */
#[Fillable(['user_id', 'type', 'status', 'body', 'is_internal'])]
class ScholarshipApplicationEvent extends Model
{
    public const SUBMITTED = 'submitted';

    public const STATUS = 'status';

    public const NOTE = 'note';

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return ['status' => ScholarshipStatus::class, 'is_internal' => 'boolean'];
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
