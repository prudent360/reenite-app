<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\PermissionRegistrar;

/**
 * Scholarships moved to a Google Form, so this removes what the in-app version left behind:
 * its tables, email templates, notifications and the scholarships.manage permission.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::disableForeignKeyConstraints();
        foreach ([
            'scholarship_interview_slots',
            'scholarship_scores',
            'scholarship_quiz_questions',
            'scholarship_application_events',
            'scholarship_application_files',
            'scholarship_applications',
            'scholarship_form_fields',
            'scholarship_programmes',
        ] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::enableForeignKeyConstraints();

        if (Schema::hasTable('email_templates')) {
            DB::table('email_templates')->where('key', 'like', 'scholarship_%')->delete();
        }
        if (Schema::hasTable('notifications')) {
            DB::table('notifications')->where('type', 'App\\Notifications\\ScholarshipNotification')->delete();
        }
        if (Schema::hasTable('permissions')) {
            $ids = DB::table('permissions')->where('name', 'scholarships.manage')->pluck('id');
            if ($ids->isNotEmpty()) {
                DB::table('role_has_permissions')->whereIn('permission_id', $ids)->delete();
                DB::table('model_has_permissions')->whereIn('permission_id', $ids)->delete();
                DB::table('permissions')->whereIn('id', $ids)->delete();
            }
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }
    }

    public function down(): void
    {
        // Nothing to restore.
    }
};
