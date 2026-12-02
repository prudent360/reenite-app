<?php

namespace App\Forms;

use App\Models\FormField;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Checks someone's answers against a form's questions and returns them tidied up, keyed by
 * question, in form order. Unknown keys are dropped; unanswered questions come back as null.
 */
class FormAnswers
{
    /**
     * @param  list<array<string, mixed>>  $fields  the form snapshot
     * @param  array<string, mixed>  $answers
     * @return array<string, mixed>
     *
     * @throws ValidationException
     */
    public static function validate(array $fields, array $answers): array
    {
        $questions = array_values(array_filter($fields, fn (array $field) => $field['type'] !== FormField::SECTION));
        $rules = [];
        $attributes = [];

        foreach ($questions as $field) {
            $key = "answers.{$field['key']}";
            $presence = $field['is_required'] ? 'required' : 'nullable';
            $attributes[$key] = 'this question';

            $rules[$key] = match ($field['type']) {
                'textarea' => [$presence, 'string', 'max:10000'],
                'number' => [$presence, 'numeric'],
                'email' => [$presence, 'email', 'max:255'],
                'phone' => [$presence, 'string', 'regex:/^\+?[0-9\s()-]{7,20}$/'],
                'date' => [$presence, 'date_format:Y-m-d'],
                'time' => [$presence, 'date_format:H:i'],
                'choice', 'select' => [$presence, Rule::in($field['options'] ?? [])],
                'choices' => [$presence, 'array', 'max:'.max(1, count($field['options'] ?? []))],
                'schedule' => ['nullable', 'array', 'max:'.($field['rows'] ?? FormField::DEFAULT_ROWS)],
                default => [$presence, 'string', 'max:2000'],
            };

            if ($field['type'] === 'choices') {
                $rules["{$key}.*"] = ['string', Rule::in($field['options'] ?? [])];
                $attributes["{$key}.*"] = 'option';
            }
            if ($field['type'] === 'schedule') {
                $rules["{$key}.*.date"] = ['nullable', 'date_format:Y-m-d'];
                $rules["{$key}.*.start"] = ['nullable', 'date_format:H:i'];
                $rules["{$key}.*.end"] = ['nullable', 'date_format:H:i'];
                $rules["{$key}.*.venue"] = ['nullable', 'string', 'max:200'];
                $rules["{$key}.*.activity"] = ['nullable', 'string', 'max:300'];
                $attributes["{$key}.*.date"] = 'date';
                $attributes["{$key}.*.start"] = 'start time';
                $attributes["{$key}.*.end"] = 'end time';
            }
        }

        $validated = Validator::make(['answers' => $answers], $rules, [
            'required' => 'Please answer this question.',
            'regex' => 'Enter a valid phone number.',
        ], $attributes)->validate()['answers'] ?? [];

        $clean = [];
        $missing = [];
        foreach ($questions as $field) {
            $value = $validated[$field['key']] ?? null;
            if ($field['type'] === 'schedule') {
                $value = self::scheduleRows(is_array($value) ? $value : []);
                if ($field['is_required'] && $value === []) {
                    $missing["answers.{$field['key']}"] = 'Fill in at least one day.';
                }
                $value = $value ?: null;
            } elseif ($field['type'] === 'choices') {
                // Keep the order the options are listed in, not the order they were tapped.
                $value = array_values(array_intersect($field['options'] ?? [], is_array($value) ? $value : [])) ?: null;
            } elseif (is_string($value)) {
                $value = trim($value) === '' ? null : trim($value);
            }
            $clean[$field['key']] = $value;
        }

        if ($missing !== []) {
            throw ValidationException::withMessages($missing);
        }

        return $clean;
    }

    /**
     * The rows someone filled in, each numbered by its place on the form (day 1, day 2...).
     *
     * @param  array<int, mixed>  $rows
     * @return list<array{day: int, date: string|null, start: string|null, end: string|null, venue: string|null, activity: string|null}>
     */
    private static function scheduleRows(array $rows): array
    {
        $filled = [];
        foreach (array_values($rows) as $index => $row) {
            $row = is_array($row) ? $row : [];
            $values = [];
            foreach (['date', 'start', 'end', 'venue', 'activity'] as $part) {
                $value = isset($row[$part]) && is_string($row[$part]) ? trim($row[$part]) : '';
                $values[$part] = $value === '' ? null : $value;
            }
            if (array_filter($values) !== []) {
                $filled[] = ['day' => $index + 1] + $values;
            }
        }

        return $filled;
    }
}
