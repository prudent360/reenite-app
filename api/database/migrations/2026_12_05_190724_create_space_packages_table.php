<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Packages: fixed-price sessions a space is booked by instead of its rates (e.g. the podcast
 * studio's Studio, Basic, Standard and Premium). The space lists the comparison rows; each package
 * says what it includes for each row.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('space_packages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('space_id')->constrained()->cascadeOnDelete();
            $table->string('name', 80);
            $table->string('description', 300)->nullable();
            $table->unsignedBigInteger('price');
            $table->unsignedInteger('duration_minutes');
            $table->json('features')->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::table('spaces', function (Blueprint $table) {
            $table->json('package_features')->nullable()->after('amenities');
        });

        Schema::table('bookings', function (Blueprint $table) {
            $table->foreignId('space_package_id')->nullable()->after('space_id')->constrained('space_packages')->nullOnDelete();
            $table->string('package_name', 80)->nullable()->after('space_package_id');
        });
    }

    public function down(): void
    {
        Schema::table('bookings', function (Blueprint $table) {
            $table->dropConstrainedForeignId('space_package_id');
            $table->dropColumn('package_name');
        });
        Schema::table('spaces', function (Blueprint $table) {
            $table->dropColumn('package_features');
        });
        Schema::dropIfExists('space_packages');
    }
};
