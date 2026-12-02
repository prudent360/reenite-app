<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Which drawing of the room the website shows for a space, e.g. "private_office": the office with
 * its desk and chair, coloured by whether it's free. Null for no drawing. (The open-plan hot desk is
 * recognised from its seat names instead.)
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('spaces', function (Blueprint $table) {
            $table->string('layout', 30)->nullable()->after('tour_video_url');
        });
        // The existing private office gets its drawing straight away.
        DB::table('spaces')->where('slug', 'like', '%private-office%')->update(['layout' => 'private_office']);
    }

    public function down(): void
    {
        Schema::table('spaces', function (Blueprint $table) {
            $table->dropColumn('layout');
        });
    }
};
