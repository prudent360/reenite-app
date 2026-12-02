<?php

namespace Database\Factories;

use App\Enums\ScholarshipStatus;
use App\Models\ScholarshipApplication;
use App\Models\ScholarshipProgramme;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<ScholarshipApplication>
 */
class ScholarshipApplicationFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'scholarship_programme_id' => ScholarshipProgramme::factory(),
            'user_id' => User::factory(),
            'status' => ScholarshipStatus::Draft,
            'answers' => [],
        ];
    }

    public function submitted(): static
    {
        return $this->state(['status' => ScholarshipStatus::Submitted, 'submitted_at' => now(), 'status_changed_at' => now(), 'form_snapshot' => []])
            ->afterCreating(fn (ScholarshipApplication $application) => $application->forceFill(['reference' => sprintf('SCH-%s-%06d', now()->format('Y'), $application->id)])->save());
    }
}
