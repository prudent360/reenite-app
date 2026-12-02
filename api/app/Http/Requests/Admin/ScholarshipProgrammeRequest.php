<?php

namespace App\Http\Requests\Admin;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ScholarshipProgrammeRequest extends FormRequest
{
    /**
     * Route middleware already checks the scholarships.manage permission.
     */
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, ValidationRule|array<mixed>|string>
     */
    public function rules(): array
    {
        return [
            'title' => ['required', 'string', 'max:150'],
            'slug' => ['nullable', 'string', 'max:160', 'alpha_dash', Rule::unique('scholarship_programmes', 'slug')->ignore($this->route('programme'))],
            'summary' => ['nullable', 'string', 'max:300'],
            'description' => ['nullable', 'string', 'max:10000'],
            'benefits' => ['nullable', 'array', 'max:20'],
            'benefits.*' => ['nullable', 'string', 'max:200'],
            'eligibility' => ['nullable', 'array', 'max:20'],
            'eligibility.*' => ['nullable', 'string', 'max:200'],
            'faqs' => ['nullable', 'array', 'max:20'],
            'faqs.*.question' => ['required', 'string', 'max:200'],
            'faqs.*.answer' => ['required', 'string', 'max:2000'],
            'tracks' => ['nullable', 'array', 'max:20'],
            'tracks.*' => ['nullable', 'string', 'max:120', 'distinct'],
            'places' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'opens_at' => ['nullable', 'date'],
            'closes_at' => ['nullable', 'date', 'after:opens_at'],
            'starts_on' => ['nullable', 'date'],
            'is_published' => ['boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:9999'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function attributes(): array
    {
        return [
            'closes_at' => 'deadline',
            'opens_at' => 'opening date',
            'starts_on' => 'start date',
            'faqs.*.question' => 'question',
            'faqs.*.answer' => 'answer',
            'tracks.*' => 'track',
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return ['closes_at.after' => 'The deadline must be after the opening date.'];
    }
}
