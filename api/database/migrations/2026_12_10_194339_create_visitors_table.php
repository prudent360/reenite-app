<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Guests a member expects at the front desk. The member shares the visitor pass link; the desk
 * signs the guest in (which tells the member) and out again.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('visitors', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $table->string('name', 120);
            $table->string('phone', 40)->nullable();
            $table->string('purpose', 160)->nullable();
            $table->date('visit_date')->index();
            $table->string('code', 6)->unique();
            $table->string('token', 64)->unique();
            $table->timestamp('arrived_at')->nullable();
            $table->foreignId('signed_in_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('left_at')->nullable();
            $table->timestamp('cancelled_at')->nullable();
            // A staff member who registered a walk-in at the desk; empty when the member did.
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('visitors');
    }
};
