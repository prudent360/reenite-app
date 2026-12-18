<?php

namespace Tests\Feature\Catalogue;

use App\Models\Service;
use Database\Seeders\ServiceCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class NdpcServiceTest extends TestCase
{
    use RefreshDatabase;

    public function test_new_sites_get_ndpc_registration_on_offer(): void
    {
        $this->seed(ServiceCatalogueSeeder::class);

        $service = Service::where('slug', 'ndpc-registration')->firstOrFail();
        $this->assertTrue($service->is_active);
        $this->assertSame('regulatory', $service->category->slug);
        $this->assertSame(['rc_number', 'sector', 'data_subjects', 'website', 'dpo'], $service->formFields->pluck('key')->all());
        $this->assertSame('Certificate issued', $service->stages->last()->name);

        $this->getJson('/api/v1/catalogue/services/ndpc-registration')->assertOk()->assertJsonPath('data.name', 'NDPC Data Protection Registration');
    }

    public function test_existing_sites_get_it_hidden_until_priced(): void
    {
        $this->seed(ServiceCatalogueSeeder::class);
        Service::where('slug', 'ndpc-registration')->first()->forceDelete();

        $migration = require database_path('migrations/2026_12_18_105938_add_ndpc_registration_service.php');
        $migration->up();
        $migration->up();

        $this->assertSame(1, Service::withTrashed()->where('slug', 'ndpc-registration')->count());
        $this->assertFalse(Service::where('slug', 'ndpc-registration')->first()->is_active);
        $this->getJson('/api/v1/catalogue/services/ndpc-registration')->assertNotFound();
    }
}
