<?php

use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

/**
 * Adds scholarships.manage (Operations Managers to start with; Super Admins always have it), so
 * deploying only needs `php artisan migrate`.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('roles')) {
            (new RolesAndPermissionsSeeder)->run();
        }
    }

    public function down(): void
    {
        // Permissions stay; removing them could lock staff out of pages mid-rollback.
    }
};
