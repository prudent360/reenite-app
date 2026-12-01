<?php

namespace App\Workspace;

/**
 * The open workspace's seating plan: 22 named seats in three zones. The website draws the room
 * (tables, the wall workstation, the lounge, walkways) for a space whose seats use these labels.
 */
class FloorPlan
{
    public const ZONE_A = 'Zone A: Wall workstation';

    public const ZONE_B = 'Zone B: Shared tables';

    public const ZONE_C = 'Zone C: Meeting and lounge';

    /**
     * label => zone, in the order customers read them.
     *
     * @return array<string, string>
     */
    public static function seats(): array
    {
        $seats = [];
        foreach (range(1, 8) as $number) {
            $seats[sprintf('A%02d', $number)] = self::ZONE_A;
        }
        foreach (range(1, 8) as $number) {
            $seats[sprintf('B%02d', $number)] = self::ZONE_B;
        }
        foreach (range(1, 6) as $number) {
            $seats[sprintf('C%02d', $number)] = self::ZONE_C;
        }

        return $seats;
    }
}
