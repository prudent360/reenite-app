<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * No-shows: when a booking was marked as a no-show and by whom (empty for automatic marking),
 * and each location's grace period before short bookings nobody checked in are marked
 * automatically (empty means off).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->timestamp('no_show_at')->nullable()->after('checked_in_via');
            $table->foreignId('no_show_by')->nullable()->after('no_show_at')->constrained('users')->nullOnDelete();
        });

        Schema::table('locations', function (Blueprint $table) {
            $table->unsignedSmallInteger('no_show_after_minutes')->nullable()->after('self_check_in');
        });
    }

    public function down(): void
    {
        Schema::table('locations', function (Blueprint $table) {
            $table->dropColumn('no_show_after_minutes');
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->dropConstrainedForeignId('no_show_by');
            $table->dropColumn('no_show_at');
        });
    }
};
