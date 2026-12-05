<?php

namespace App\Workspace;

use App\Models\Space;
use Illuminate\Support\Facades\DB;

/**
 * The podcast studio's starting packages (prices in kobo). Staff change them in Admin, Workspace,
 * Spaces, on the studio's page.
 */
class StudioPackages
{
    /**
     * @var list<array{key: string, label: string}>
     */
    public const FEATURES = [
        ['key' => 'studio_access', 'label' => 'Studio access'],
        ['key' => 'lighting', 'label' => 'Lighting'],
        ['key' => 'microphones', 'label' => 'Microphones'],
        ['key' => 'recording_assistance', 'label' => 'Recording assistance'],
        ['key' => 'camera_recording', 'label' => 'Camera recording'],
        ['key' => 'full_editing', 'label' => 'Full editing'],
        ['key' => 'social_clips', 'label' => 'Social media clips'],
        ['key' => 'thumbnail', 'label' => 'Thumbnail'],
    ];

    /**
     * @return list<array{name: string, price: int, duration_minutes: int, features: array<string, true|string>}>
     */
    public static function packages(): array
    {
        $studio = ['studio_access' => true, 'lighting' => true];
        $basic = $studio + ['microphones' => true, 'recording_assistance' => true, 'camera_recording' => true];
        $standard = $basic + ['full_editing' => true, 'social_clips' => '1'];

        return [
            ['name' => 'Studio', 'price' => 500_000, 'duration_minutes' => 60, 'features' => $studio],
            ['name' => 'Basic', 'price' => 1_200_000, 'duration_minutes' => 60, 'features' => $basic],
            ['name' => 'Standard', 'price' => 2_500_000, 'duration_minutes' => 60, 'features' => $standard],
            ['name' => 'Premium', 'price' => 4_000_000, 'duration_minutes' => 120, 'features' => ['social_clips' => '5', 'thumbnail' => true] + $standard],
        ];
    }

    public static function apply(Space $space): void
    {
        DB::transaction(function () use ($space) {
            $space->update(['package_features' => self::FEATURES]);
            foreach (self::packages() as $index => $package) {
                $space->packages()->create($package + ['sort_order' => $index]);
            }
        });
    }
}
