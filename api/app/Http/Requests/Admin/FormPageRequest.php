<?php

namespace App\Http\Requests\Admin;

use Illuminate\Contracts\Validation\ValidationRule;
use Illuminate\Foundation\Http\FormRequest;

/**
 * A form page's settings: its title, web address, intro and where WhatsApp answers go.
 */
class FormPageRequest extends FormRequest
{
    /**
     * Route middleware already checks the content.manage permission.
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
            'slug' => ['nullable', 'string', 'max:120', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/'],
            'eyebrow' => ['nullable', 'string', 'max:80'],
            'intro' => ['nullable', 'string', 'max:3000'],
            'success_message' => ['nullable', 'string', 'max:1000'],
            'whatsapp_number' => ['nullable', 'string', 'regex:/^\+?[0-9\s]{8,20}$/'],
            'is_published' => ['boolean'],
        ];
    }

    /**
     * @return array<string, string>
     */
    public function messages(): array
    {
        return [
            'slug.regex' => 'Use lowercase letters, numbers and dashes only, e.g. event-brief.',
            'whatsapp_number.regex' => 'Enter the number with its country code, e.g. 2348012345678.',
        ];
    }
}
