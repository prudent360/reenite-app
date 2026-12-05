<?php

namespace Database\Factories;

use App\Models\Space;
use App\Models\SpacePackage;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SpacePackage>
 */
class SpacePackageFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'space_id' => Space::factory(),
            'name' => fake()->unique()->randomElement(['Studio', 'Basic', 'Standard', 'Premium']),
            'price' => 1_200_000,
            'duration_minutes' => 60,
            'features' => [],
            'sort_order' => 0,
            'is_active' => true,
        ];
    }
}
