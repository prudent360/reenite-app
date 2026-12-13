<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Games: what can be played on a games space (the PS5), each with its own price per hour. A space
 * with active games is booked by the hour with a game chosen, at that game's price.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('space_games', function (Blueprint $table) {
            $table->id();
            $table->foreignId('space_id')->constrained()->cascadeOnDelete();
            $table->string('name', 80);
            $table->string('description', 200)->nullable();
            $table->unsignedBigInteger('price');
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->foreignId('space_game_id')->nullable()->after('package_name')->constrained('space_games')->nullOnDelete();
            $table->string('game_name', 80)->nullable()->after('space_game_id');
        });
    }

    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropConstrainedForeignId('space_game_id');
            $table->dropColumn('game_name');
        });
        Schema::dropIfExists('space_games');
    }
};
