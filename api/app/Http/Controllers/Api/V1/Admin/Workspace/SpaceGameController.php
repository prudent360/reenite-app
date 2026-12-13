<?php

namespace App\Http\Controllers\Api\V1\Admin\Workspace;

use App\Http\Controllers\Controller;
use App\Http\Resources\SpaceGameResource;
use App\Models\Space;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * The games a games space (the PS5) offers, each with its price per hour, saved together.
 */
class SpaceGameController extends Controller
{
    public function index(Space $space): JsonResponse
    {
        return $this->present($space);
    }

    /**
     * Replaces the games as a set. Games left out are deleted; bookings already made keep the game's name.
     */
    public function update(Request $request, Space $space): JsonResponse
    {
        $validated = $request->validate([
            'games' => ['present', 'array', 'max:60'],
            'games.*.id' => ['nullable', 'integer'],
            'games.*.name' => ['required', 'string', 'max:80', 'distinct:ignore_case'],
            'games.*.description' => ['nullable', 'string', 'max:200'],
            'games.*.price' => ['required', 'integer', 'min:0', 'max:10000000000'],
            'games.*.is_active' => ['boolean'],
        ], [
            'games.*.name.required' => 'Give every game a name.',
            'games.*.name.distinct' => 'Two games have the same name.',
            'games.*.price.required' => 'Give every game a price per hour.',
        ]);

        DB::transaction(function () use ($space, $validated) {
            $existing = $space->games()->get()->keyBy('id');
            $kept = [];
            foreach (array_values($validated['games']) as $index => $data) {
                $attributes = [
                    'name' => trim($data['name']),
                    'description' => filled($data['description'] ?? null) ? trim($data['description']) : null,
                    'price' => $data['price'],
                    'is_active' => $data['is_active'] ?? true,
                    'sort_order' => $index,
                ];
                $game = isset($data['id']) ? $existing->get((int) $data['id']) : null;
                $game ? $game->update($attributes) : $game = $space->games()->create($attributes);
                $kept[] = $game->id;
            }
            $space->games()->whereNotIn('id', $kept)->delete();
        });

        return $this->present($space->refresh());
    }

    private function present(Space $space): JsonResponse
    {
        return response()->json(['data' => ['games' => SpaceGameResource::collection($space->games()->get())]]);
    }
}
