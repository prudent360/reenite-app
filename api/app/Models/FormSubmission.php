<?php

namespace App\Models;

use App\Forms\FormSummary;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Someone's answers to a form, with the questions as they were when they sent it.
 */
#[Fillable(['name', 'phone', 'email', 'answers', 'form_snapshot', 'read_at'])]
class FormSubmission extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'answers' => 'array',
            'form_snapshot' => 'array',
            'read_at' => 'datetime',
        ];
    }

    /**
     * @return BelongsTo<Form, $this>
     */
    public function form(): BelongsTo
    {
        return $this->belongsTo(Form::class);
    }

    /**
     * The response as a WhatsApp message: bold headings, one line per answer.
     */
    public function summary(): string
    {
        return FormSummary::text($this);
    }
}
