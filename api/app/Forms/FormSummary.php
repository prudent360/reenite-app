<?php

namespace App\Forms;

use App\Models\FormField;
use App\Models\FormSubmission;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Throwable;

/**
 * A response written out as a WhatsApp message (WhatsApp shows *text* in bold): the form's title,
 * who sent it, then each section with its answers. Unanswered questions are left out.
 */
class FormSummary
{
    public static function text(FormSubmission $submission): string
    {
        $title = Str::upper($submission->form?->title ?? 'Form response');
        $lines = ["📋 *{$title}*"];
        if ($submission->reference) {
            $lines[] = "Ref: {$submission->reference}";
        }
        $lines[] = "👤 *Name:* {$submission->name}";
        $lines[] = "📞 *Phone:* {$submission->phone}";
        if ($submission->email) {
            $lines[] = "✉️ *Email:* {$submission->email}";
        }

        $answers = $submission->answers ?? [];
        $section = 0;
        $pendingHeading = null;
        foreach ($submission->form_snapshot ?? [] as $field) {
            if ($field['type'] === FormField::SECTION) {
                $section++;
                $pendingHeading = sprintf('*%02d. %s*', $section, Str::upper($field['label']));

                continue;
            }

            $answer = self::answer($field, $answers[$field['key']] ?? null);
            if ($answer === null) {
                continue;
            }
            if ($pendingHeading) {
                $lines[] = '';
                $lines[] = $pendingHeading;
                $pendingHeading = null;
            }
            // "What type of event is this?" needs no colon after it.
            $label = preg_match('/[?:.]$/u', $field['label']) ? "*{$field['label']}*" : "*{$field['label']}:*";
            $lines[] = str_contains($answer, "\n")
                ? "• *{$field['label']}*\n{$answer}"
                : "• {$label} {$answer}";
        }

        return implode("\n", $lines);
    }

    /**
     * One answer as text, or null if it wasn't answered.
     *
     * @param  array<string, mixed>  $field
     */
    public static function answer(array $field, mixed $value): ?string
    {
        if ($value === null || $value === '' || $value === []) {
            return null;
        }

        return match ($field['type']) {
            'choices' => implode(', ', (array) $value),
            'date' => self::date((string) $value),
            'time' => self::time((string) $value),
            'schedule' => implode("\n", array_map(fn (array $row) => self::scheduleRow($row), (array) $value)),
            default => (string) $value,
        };
    }

    /**
     * @param  array<string, mixed>  $row
     */
    private static function scheduleRow(array $row): string
    {
        $when = self::date($row['date'] ?? null) ?? 'Date to be confirmed';
        $hours = array_filter([self::time($row['start'] ?? null), self::time($row['end'] ?? null)]);
        if ($hours !== []) {
            $when .= ' ('.implode(' to ', $hours).')';
        }
        $line = "  ◦ Day {$row['day']}: {$when}";
        if (filled($row['venue'] ?? null)) {
            $line .= "\n    Venue: {$row['venue']}";
        }
        if (filled($row['activity'] ?? null)) {
            $line .= "\n    Activity: {$row['activity']}";
        }

        return $line;
    }

    private static function date(?string $value): ?string
    {
        if (! $value) {
            return null;
        }
        try {
            return Carbon::createFromFormat('Y-m-d', $value)->format('D j M Y');
        } catch (Throwable) {
            return $value;
        }
    }

    private static function time(?string $value): ?string
    {
        if (! $value) {
            return null;
        }
        try {
            return Carbon::createFromFormat('H:i', $value)->format('g:ia');
        } catch (Throwable) {
            return $value;
        }
    }
}
