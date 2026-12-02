<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * The first form page: the 4-day event coverage questionnaire, at reenite.com/forms/event-coverage.
 * Staff can change any of it under Admin > Forms. Skipped if the address is already taken.
 */
return new class extends Migration
{
    private const SLUG = 'event-coverage';

    public function up(): void
    {
        if (DB::table('forms')->where('slug', self::SLUG)->exists()) {
            return;
        }

        $now = now();
        $formId = DB::table('forms')->insertGetId([
            'title' => '4-Day Event Coverage Questionnaire',
            'slug' => self::SLUG,
            'eyebrow' => 'Event coverage brief',
            'intro' => "Let's plan your 4-day event coverage.\n\nTap your preferences below and send your answers. Once we have them, we'll get back to you with a clear plan and quote. It takes about 2 minutes.",
            'success_message' => "Thank you! We'll review your brief and get back to you with a clear plan and quote.",
            'whatsapp_number' => null,
            'is_published' => true,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $hours = ['2–4 hours', '4–6 hours', '6–8 hours', 'Full day (8+ hours)'];
        $fields = [
            ['section', 'event_basics', 'Event basics', 'Tell us about the occasion and your 4-day schedule.'],
            ['choice', 'event_type', 'What type of event is this?', null, ['Wedding', 'Conference / Seminar', 'Church / Religious Program', 'Birthday / Celebration', 'Corporate Event', 'Other']],
            ['text', 'event_overview', 'Brief overview of what happens across the 4 days', null, [], 'placeholder' => 'Optional'],
            ['schedule', 'schedule', 'Date, time, location and main activity for each day', 'Fill in what you know so far. Approximate times are fine.', [], 'rows' => 4],
            ['choice', 'coverage_duration', 'Do you need us there the whole time, or only for certain moments?', null, ['Full duration each day', 'Specific moments only', 'Varies by day']],

            ['section', 'photos', 'Photos (per day)', 'Photography coverage, turnaround and key shots.'],
            ['choice', 'photo_hours', 'How many hours of photo coverage do you need each day?', null, [...$hours, 'Varies by day']],
            ['choice', 'photo_turnaround', 'How fast do you need the photos?', null, ['Same day', 'Next day', 'Within a week', 'Quick highlights first, full set later']],
            ['choice', 'photos_per_day', 'Roughly how many edited photos do you expect per day?', null, ['30–50 photos', '50–100 photos', '100–200 photos', '200+ photos', 'Open to your recommendation']],
            ['choices', 'must_have_shots', 'Any must-have shots?', 'Select all that apply.', ['VIPs & key guests', 'Group / family portraits', 'Décor & venue details', 'Candid moments', 'Stage / performances / speeches']],
            ['text', 'photo_notes', 'Any specific people, moments or details to capture?', null, [], 'placeholder' => 'Optional'],

            ['section', 'video', 'Video (per day)', 'Filming hours, style, format and deliverables.'],
            ['choice', 'filming_hours', 'How many hours of filming do you need each day?', null, [...$hours, 'No video needed']],
            ['choices', 'video_types', 'What type of video do you want?', 'Select all that apply.', ['Long-form (full event / documentary)', 'Short-form (Reels, TikTok, Stories)', 'Trailer or highlight reel', 'Raw footage']],
            ['choice', 'video_format', 'What format?', null, ['Landscape (horizontal)', 'Portrait (vertical)', 'Both']],
            ['choice', 'video_count', 'How many videos in total?', null, ['1–2', '3–5', '5+', 'Flexible / Custom']],
            ['choices', 'video_lengths', 'How long should each video be?', 'Select all that apply.', ['Under 1 min', '1–3 mins', '5–15 mins', 'Full event length']],
            ['text', 'video_notes', 'Any notes on video count or length?', null, [], 'placeholder' => 'Optional'],
            ['choice', 'video_structure', 'One video per day, or one combined video for all 4 days?', null, ['One video per day', 'One combined video for all 4 days', 'Both']],
            ['choices', 'video_extras', 'Do you want music, captions, logos or a voiceover?', 'Select all that apply.', ['Background music', 'Captions / subtitles', 'Logos / branding', 'Voiceover', 'None']],

            ['section', 'delivery', 'Delivery & extras', "How you'd like to receive your files, and any add-ons."],
            ['choices', 'delivery_method', 'How would you like the files delivered?', 'Select all that apply.', ['Online gallery', 'Google Drive link', 'Flash drive']],
            ['choice', 'prints_album', 'Do you want prints or an album?', null, ['Prints only', 'Photo album', 'Both', 'No, digital files only']],
            ['choice', 'live_posting', 'Do you need anything posted live during the event?', null, ['Yes', 'No']],
            ['choice', 'style_reference', 'Do you have a reference photo or video style you like?', null, ["Yes, I'll send examples on WhatsApp", 'No, I trust your creative direction']],
            ['text', 'style_link', 'Reference link or style notes', null, [], 'placeholder' => 'Optional: an Instagram, Pinterest or YouTube link'],
        ];

        $rows = [];
        foreach ($fields as $index => $field) {
            [$type, $key, $label, $help] = $field;
            $rows[] = [
                'form_id' => $formId,
                'key' => $key,
                'label' => $label,
                'type' => $type,
                'options' => json_encode(array_values($field[4] ?? []), JSON_UNESCAPED_UNICODE),
                'placeholder' => $field['placeholder'] ?? null,
                'help_text' => $help,
                'is_required' => false,
                'rows' => $field['rows'] ?? null,
                'sort_order' => $index,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }
        DB::table('form_fields')->insert($rows);
    }

    public function down(): void
    {
        DB::table('forms')->where('slug', self::SLUG)->delete();
    }
};
