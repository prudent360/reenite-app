<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * A "Gaming" space type for the PS5, so staff can add the console as a space and list its games.
 * Left alone if a type with that slug already exists.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (DB::table('space_types')->where('slug', 'gaming')->exists()) {
            return;
        }

        DB::table('space_types')->insert([
            'name' => 'Gaming',
            'slug' => 'gaming',
            'description' => 'Play on our PS5. Pick a game and book by the hour.',
            'icon' => 'gamepad-2',
            'booking_mode' => 'exclusive',
            'is_active' => true,
            'sort_order' => (int) DB::table('space_types')->max('sort_order') + 1,
            'created_at' => now(),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        // Spaces may use it by now; it stays.
    }
};
