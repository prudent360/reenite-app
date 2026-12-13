<?php

namespace Database\Factories;

use App\Models\Space;
use App\Models\SpaceGame;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<SpaceGame>
 */
class SpaceGameFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'space_id' => Space::factory(),
            'name' => fake()->unique()->randomElement(['EA FC 26', 'GTA V', 'Mortal Kombat 1', 'Call of Duty', 'NBA 2K26']),
            'price' => 200_000,
            'sort_order' => 0,
            'is_active' => true,
        ];
    }
}
