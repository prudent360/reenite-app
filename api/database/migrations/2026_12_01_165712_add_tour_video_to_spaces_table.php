<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * A walkthrough video for each space (a YouTube or Vimeo link, or a direct .mp4 or .webm address),
 * shown on the space's page and, for the featured space, on the homepage.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('spaces', function (Blueprint $table) {
            $table->string('tour_video_url', 500)->nullable()->after('photo_path');
        });
    }

    public function down(): void
    {
        Schema::table('spaces', function (Blueprint $table) {
            $table->dropColumn('tour_video_url');
        });
    }
};
