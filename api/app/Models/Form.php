<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * A page with a form that staff build (a questionnaire, a brief, a request), shown at
 * reenite.com/forms/{slug}. Anyone can fill it in; responses are saved and listed in the admin.
 */
#[Fillable(['title', 'slug', 'eyebrow', 'intro', 'success_message', 'whatsapp_number', 'is_published'])]
class Form extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_published' => 'boolean',
        ];
    }

    /**
     * @return HasMany<FormField, $this>
     */
    public function fields(): HasMany
    {
        return $this->hasMany(FormField::class)->orderBy('sort_order')->orderBy('id');
    }

    /**
     * @return HasMany<FormSubmission, $this>
     */
    public function submissions(): HasMany
    {
        return $this->hasMany(FormSubmission::class);
    }

    /**
     * The questions as they are now, in order: what a response is checked against and keeps.
     *
     * @return list<array<string, mixed>>
     */
    public function snapshot(): array
    {
        return $this->fields->map(fn (FormField $field) => $field->toSnapshot())->values()->all();
    }
}
