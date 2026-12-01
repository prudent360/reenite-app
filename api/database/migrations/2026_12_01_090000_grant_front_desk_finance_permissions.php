<?php

use Database\Seeders\RolesAndPermissionsSeeder;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Schema;

/**
 * Lets Front Desk see payments, approve bank transfers and manage invoices, so deploying only
 * needs `php artisan migrate`. Refunds and coupons stay with Finance and admins.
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
