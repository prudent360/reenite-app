<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One item on a form: a section heading, or a question.
 *
 * "choice" is pick one and "choices" pick any number, both shown as tappable chips; "select" is
 * a dropdown. "schedule" asks for a few rows of date, start and end time, venue and what happens
 * (one row per day of an event), as many rows as `rows` says.
 */
#[Fillable(['key', 'label', 'type', 'options', 'placeholder', 'help_text', 'is_required', 'rows', 'sort_order'])]
class FormField extends Model
{
    public const SECTION = 'section';

    public const TYPES = ['section', 'text', 'textarea', 'choice', 'choices', 'select', 'number', 'email', 'phone', 'date', 'time', 'schedule'];

    /** Types that need a list of options to choose from. */
    public const WITH_OPTIONS = ['choice', 'choices', 'select'];

    /** Rows a schedule shows when staff don't say. */
    public const DEFAULT_ROWS = 3;

    public const MAX_ROWS = 14;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'options' => 'array',
            'is_required' => 'boolean',
            'rows' => 'integer',
            'sort_order' => 'integer',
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
     * The field as a response stores it, so old responses still read correctly after the form changes.
     *
     * @return array{key: string, label: string, type: string, options: list<string>, placeholder: string|null, help_text: string|null, is_required: bool, rows: int|null}
     */
    public function toSnapshot(): array
    {
        return [
            'key' => $this->key,
            'label' => $this->label,
            'type' => $this->type,
            'options' => array_values($this->options ?? []),
            'placeholder' => $this->placeholder,
            'help_text' => $this->help_text,
            'is_required' => $this->type !== self::SECTION && $this->is_required,
            'rows' => $this->type === 'schedule' ? ($this->rows ?: self::DEFAULT_ROWS) : null,
        ];
    }
}
