<?php

use App\Models\Space;
use App\Workspace\StudioPackages;
use Illuminate\Database\Migrations\Migration;

/**
 * Sets up the podcast studio's four packages, so deploying needs no typing in the admin. Studios
 * that already have packages are left alone.
 */
return new class extends Migration
{
    public function up(): void
    {
        Space::query()
            ->whereHas('type', fn ($query) => $query->where('slug', 'podcast-studio'))
            ->whereDoesntHave('packages')
            ->each(fn (Space $space) => StudioPackages::apply($space));
    }

    public function down(): void
    {
        // Packages may have been edited since; they stay.
    }
};
