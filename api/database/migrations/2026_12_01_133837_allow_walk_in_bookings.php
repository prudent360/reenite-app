<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Spaces were set up needing an hour's notice, so someone walking in at 2:36 couldn't book until
 * 3:45. Spaces still on that one-hour default now take walk-ins; anything else an admin chose
 * (such as a day's notice for event halls) is left alone.
 */
return new class extends Migration
{
    public function up(): void
    {
        DB::table('spaces')->where('min_notice_minutes', 60)->update(['min_notice_minutes' => 0]);
    }

    public function down(): void
    {
        DB::table('spaces')->where('min_notice_minutes', 0)->update(['min_notice_minutes' => 60]);
    }
};
