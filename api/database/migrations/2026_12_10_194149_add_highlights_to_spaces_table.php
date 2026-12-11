<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Selling points: the ticked list shown where a space is featured on the homepage. Podcast
 * studios start with the lines the homepage showed before, so nothing changes until staff edit them.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('spaces', function (Blueprint $table) {
            $table->json('highlights')->nullable()->after('amenities');
        });

        $studioTypes = DB::table('space_types')->where('slug', 'podcast-studio')->pluck('id');
        DB::table('spaces')->whereIn('space_type_id', $studioTypes)->update(['highlights' => json_encode([
            'Sound-treated room, so your audio comes out clean',
            'Microphones set up and ready when you arrive',
            'Choose a package and pay online',
            'Steady power and fast WiFi through every session',
        ])]);
    }

    public function down(): void
    {
        Schema::table('spaces', function (Blueprint $table) {
            $table->dropColumn('highlights');
        });
    }
};
