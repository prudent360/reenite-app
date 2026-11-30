<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Customer teams: an account owner invites people (an accountant, a co-founder) to use their account.
 * A member opens the owner's account with a token that remembers which membership it came from, so
 * removing someone ends their access straight away.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('account_members', function (Blueprint $table) {
            $table->id();
            $table->foreignId('owner_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->cascadeOnDelete();
            $table->string('email');
            $table->string('role', 20);
            $table->string('invite_token_hash', 64)->nullable()->unique();
            $table->timestamp('invited_at');
            $table->timestamp('accepted_at')->nullable();
            $table->timestamp('last_opened_at')->nullable();
            $table->timestamps();

            $table->unique(['owner_id', 'email']);
        });

        Schema::table('personal_access_tokens', function (Blueprint $table) {
            $table->foreignId('account_member_id')->nullable()->after('impersonator_id')->constrained('account_members')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('personal_access_tokens', function (Blueprint $table) {
            $table->dropConstrainedForeignId('account_member_id');
        });
        Schema::dropIfExists('account_members');
    }
};
