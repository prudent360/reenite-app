<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Scholarship programmes run on reenite.com: each has its own application form (built by staff),
 * and signed-in customers apply, save drafts and follow their application's status.
 *
 * Indexes and foreign keys have short names: MySQL refuses names over 64 characters, and the ones
 * Laravel makes from these table names are longer.
 */
return new class extends Migration
{
    public function up(): void
    {
        // An earlier attempt on MySQL could stop partway (table creation can't be rolled back there),
        // leaving some of these brand-new, empty tables behind. Clear them so this runs cleanly.
        $this->dropTables();

        Schema::create('scholarship_programmes', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->string('slug')->unique();
            $table->string('summary', 300)->nullable();
            $table->text('description')->nullable();
            $table->json('benefits')->nullable();
            $table->json('eligibility')->nullable();
            $table->json('faqs')->nullable();
            $table->json('tracks')->nullable();
            $table->unsignedInteger('places')->nullable();
            $table->string('cover_path')->nullable();
            $table->timestamp('opens_at')->nullable();
            $table->timestamp('closes_at')->nullable();
            $table->date('starts_on')->nullable();
            $table->boolean('is_published')->default(false);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });

        Schema::create('scholarship_form_fields', function (Blueprint $table) {
            $table->id();
            $table->foreignId('scholarship_programme_id')->constrained(indexName: 'sch_fields_programme_fk')->cascadeOnDelete();
            $table->string('key', 60);
            $table->string('label', 200);
            $table->string('type', 20);
            $table->json('options')->nullable();
            $table->string('placeholder', 200)->nullable();
            $table->string('help_text', 500)->nullable();
            $table->boolean('is_required')->default(true);
            $table->unsignedInteger('max_words')->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['scholarship_programme_id', 'key'], 'sch_fields_programme_key_unique');
        });

        Schema::create('scholarship_applications', function (Blueprint $table) {
            $table->id();
            $table->foreignId('scholarship_programme_id')->constrained(indexName: 'sch_apps_programme_fk')->cascadeOnDelete();
            $table->foreignId('user_id')->constrained(indexName: 'sch_apps_user_fk')->cascadeOnDelete();
            $table->string('reference')->nullable()->unique('sch_apps_reference_unique');
            $table->string('status', 20)->default('draft')->index('sch_apps_status_index');
            $table->string('track')->nullable();
            $table->json('answers')->nullable();
            $table->json('form_snapshot')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamp('status_changed_at')->nullable();
            $table->timestamp('reminded_at')->nullable();
            $table->timestamps();

            $table->unique(['scholarship_programme_id', 'user_id'], 'sch_apps_programme_user_unique');
        });

        Schema::create('scholarship_application_files', function (Blueprint $table) {
            $table->id();
            $table->foreignId('scholarship_application_id')->constrained(indexName: 'sch_files_application_fk')->cascadeOnDelete();
            $table->string('field_key', 60);
            $table->string('path');
            $table->string('original_name');
            $table->string('mime')->nullable();
            $table->unsignedBigInteger('size')->default(0);
            $table->timestamps();

            $table->unique(['scholarship_application_id', 'field_key'], 'sch_files_application_field_unique');
        });

        Schema::create('scholarship_application_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('scholarship_application_id')->constrained(indexName: 'sch_events_application_fk')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained(indexName: 'sch_events_user_fk')->nullOnDelete();
            $table->string('type', 20);
            $table->string('status', 20)->nullable();
            $table->text('body')->nullable();
            $table->boolean('is_internal')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        $this->dropTables();
    }

    private function dropTables(): void
    {
        Schema::dropIfExists('scholarship_application_events');
        Schema::dropIfExists('scholarship_application_files');
        Schema::dropIfExists('scholarship_applications');
        Schema::dropIfExists('scholarship_form_fields');
        Schema::dropIfExists('scholarship_programmes');
    }
};
