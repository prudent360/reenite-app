<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Pages with a form, built by staff (reenite.com/forms/{slug}). Anyone can fill one in without an
 * account; each response is saved for staff and can also be sent to Reenite on WhatsApp.
 *
 * Index and key names are spelled out, as MySQL allows at most 64 characters.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('forms', function (Blueprint $table) {
            $table->id();
            $table->string('title');
            $table->string('slug')->unique();
            $table->string('eyebrow', 80)->nullable();
            $table->text('intro')->nullable();
            $table->text('success_message')->nullable();
            $table->string('whatsapp_number', 20)->nullable();
            $table->boolean('is_published')->default(false);
            $table->timestamps();
        });

        Schema::create('form_fields', function (Blueprint $table) {
            $table->id();
            $table->foreignId('form_id')->constrained(indexName: 'form_fields_form_fk')->cascadeOnDelete();
            $table->string('key', 60);
            $table->string('label', 200);
            $table->string('type', 20);
            $table->json('options')->nullable();
            $table->string('placeholder', 200)->nullable();
            $table->string('help_text', 500)->nullable();
            $table->boolean('is_required')->default(false);
            $table->unsignedTinyInteger('rows')->nullable();
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->unique(['form_id', 'key'], 'form_fields_form_key_unique');
        });

        Schema::create('form_submissions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('form_id')->constrained(indexName: 'form_submissions_form_fk')->cascadeOnDelete();
            $table->string('reference', 30)->nullable()->unique('form_submissions_reference_unique');
            $table->string('name', 150);
            $table->string('phone', 30);
            $table->string('email')->nullable();
            $table->json('answers');
            $table->json('form_snapshot');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->index(['form_id', 'created_at'], 'form_submissions_form_created_index');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('form_submissions');
        Schema::dropIfExists('form_fields');
        Schema::dropIfExists('forms');
    }
};
