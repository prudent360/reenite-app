<?php

namespace App\Http\Requests\Admin;

use App\Models\FormField;
use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class SyncFormFieldsRequest extends FormRequest
{
    /**
     * Route middleware already checks the content.manage permission.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * Every section and question in display order. Items with an id are updated, the rest created.
     *
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'fields' => ['present', 'array', 'max:120'],
            'fields.*.id' => ['nullable', 'integer'],
            'fields.*.key' => ['required', 'string', 'max:60', 'regex:/^[a-z][a-z0-9_]*$/', 'distinct'],
            'fields.*.label' => ['required', 'string', 'max:200'],
            'fields.*.type' => ['required', Rule::in(FormField::TYPES)],
            'fields.*.options' => ['nullable', 'array', 'max:40'],
            'fields.*.options.*' => ['string', 'max:150', 'distinct'],
            'fields.*.placeholder' => ['nullable', 'string', 'max:200'],
            'fields.*.help_text' => ['nullable', 'string', 'max:500'],
            'fields.*.is_required' => ['boolean'],
            'fields.*.rows' => ['nullable', 'integer', 'min:1', 'max:'.FormField::MAX_ROWS],
        ];
    }

    /**
     * Questions with options need at least two of them.
     *
     * @return array<int, callable(Validator): void>
     */
    public function after(): array
    {
        return [
            function (Validator $validator): void {
                foreach ($this->input('fields', []) as $index => $field) {
                    if (in_array($field['type'] ?? '', FormField::WITH_OPTIONS, true) && count(array_filter($field['options'] ?? [])) < 2) {
                        $validator->errors()->add("fields.{$index}.options", 'Add at least two options for this question.');
                    }
                }
            },
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'fields.*.key' => 'key',
            'fields.*.label' => 'question',
            'fields.*.type' => 'answer type',
            'fields.*.options' => 'options',
            'fields.*.options.*' => 'option',
            'fields.*.rows' => 'number of days',
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'fields.*.key.regex' => 'Keys must start with a letter and use lowercase letters, numbers and underscores.',
            'fields.*.key.distinct' => 'Each question needs a unique key.',
        ];
    }
}
