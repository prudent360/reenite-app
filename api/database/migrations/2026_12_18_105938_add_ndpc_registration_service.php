<?php

use App\Models\Service;
use App\Models\ServiceCategory;
use Database\Seeders\ServiceCatalogueSeeder;
use Illuminate\Database\Migrations\Migration;

/**
 * Adds NDPC (data protection) registration to the Regulatory services on sites that already have
 * a catalogue. It starts hidden: set its price in Admin > Services, then switch it on. Fresh
 * installs get it from ServiceCatalogueSeeder instead.
 */
return new class extends Migration
{
    public function up(): void
    {
        $category = ServiceCategory::where('slug', 'regulatory')->first();
        if (! $category || Service::withTrashed()->where('slug', ServiceCatalogueSeeder::NDPC['slug'])->exists()) {
            return;
        }

        ServiceCatalogueSeeder::createService($category, ServiceCatalogueSeeder::NDPC, (int) $category->services()->max('sort_order') + 1, isActive: false);
    }

    public function down(): void
    {
        Service::withTrashed()->where('slug', ServiceCatalogueSeeder::NDPC['slug'])->first()?->forceDelete();
    }
};
