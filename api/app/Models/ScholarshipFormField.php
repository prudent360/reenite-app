<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One question on a scholarship's application form. Uses the same answer types as service intake
 * forms (except "people"), plus "section": a heading that starts a new step of the form.
 */
#[Fillable(['key', 'label', 'type', 'options', 'placeholder', 'help_text', 'is_required', 'max_words', 'sort_order'])]
class ScholarshipFormField extends Model
{
    public const SECTION = 'section';

    /** Answer types an application form can use. */
    public const TYPES = ['section', 'text', 'textarea', 'number', 'email', 'phone', 'date', 'select', 'radio', 'checkbox', 'file'];

    /** Types where a word limit makes sense. */
    public const WORD_LIMITED = ['text', 'textarea'];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'options' => 'array',
            'is_required' => 'boolean',
            'max_words' => 'integer',
            'sort_order' => 'integer',
        ];
    }

    /**
     * @return BelongsTo<ScholarshipProgramme, $this>
     */
    public function programme(): BelongsTo
    {
        return $this->belongsTo(ScholarshipProgramme::class, 'scholarship_programme_id');
    }

    /**
     * The field as stored on an application when it's submitted.
     *
     * @return array{key: string, label: string, type: string, options: list<string>, placeholder: string|null, help_text: string|null, is_required: bool, max_words: int|null}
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
            'max_words' => $this->max_words,
        ];
    }
}
