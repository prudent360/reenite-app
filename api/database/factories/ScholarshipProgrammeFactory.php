<?php

namespace Database\Factories;

use App\Models\ScholarshipProgramme;
use Illuminate\Database\Eloquent\Factories\Factory;
use Illuminate\Support\Str;

/**
 * @extends Factory<ScholarshipProgramme>
 */
class ScholarshipProgrammeFactory extends Factory
{
    /**
     * Open for applications, closing in two weeks.
     *
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        $title = 'Tech Scholarship '.fake()->unique()->numberBetween(2027, 2999);

        return [
            'title' => $title,
            'slug' => Str::slug($title),
            'summary' => 'Free training in software development for young people in Akwa Ibom.',
            'description' => 'A twelve-week programme at Reenite Spaces.',
            'benefits' => ['Free tuition', 'A desk at Reenite for the programme'],
            'eligibility' => ['Aged 18 to 30', 'Living in Akwa Ibom'],
            'faqs' => [],
            'tracks' => [],
            'places' => 20,
            'opens_at' => now()->subDay(),
            'closes_at' => now()->addWeeks(2),
            'is_published' => true,
        ];
    }

    public function closed(): static
    {
        return $this->state(['opens_at' => now()->subMonth(), 'closes_at' => now()->subDay()]);
    }

    public function unpublished(): static
    {
        return $this->state(['is_published' => false]);
    }
}
