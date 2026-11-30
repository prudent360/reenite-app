<?php

namespace Database\Factories;

use App\Models\AccountMember;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<AccountMember>
 */
class AccountMemberFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'owner_id' => User::factory(),
            'email' => fake()->unique()->safeEmail(),
            'role' => AccountMember::MANAGER,
            'invited_at' => now(),
        ];
    }

    public function accepted(?User $member = null): static
    {
        return $this->state(fn (array $attributes) => [
            'user_id' => $member?->id ?? User::factory(),
            'email' => $member?->email ?? $attributes['email'],
            'accepted_at' => now(),
        ]);
    }

    public function viewer(): static
    {
        return $this->state(['role' => AccountMember::VIEWER]);
    }
}
