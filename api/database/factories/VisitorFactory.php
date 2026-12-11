<?php

namespace Database\Factories;

use App\Models\User;
use App\Models\Visitor;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Visitor>
 */
class VisitorFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'user_id' => User::factory(),
            'name' => fake()->name(),
            'phone' => fake()->numerify('080########'),
            'visit_date' => now()->timezone((string) config('app.display_timezone'))->toDateString(),
        ];
    }

    public function arrived(): static
    {
        return $this->state(fn () => ['arrived_at' => now()]);
    }
}
