<?php

namespace App\Http\Controllers\Api\V1\Admin\Workspace;

use App\Http\Controllers\Controller;
use App\Http\Resources\SpacePackageResource;
use App\Models\Space;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * A space's packages and the comparison rows they're described by, edited and saved together.
 */
class SpacePackageController extends Controller
{
    public function index(Space $space): JsonResponse
    {
        return $this->present($space);
    }

    /**
     * Replaces the rows and packages as a set. Packages left out are deleted; bookings already made
     * keep the package's name.
     */
    public function update(Request $request, Space $space): JsonResponse
    {
        $validated = $request->validate([
            'features' => ['present', 'array', 'max:30'],
            'features.*.key' => ['required', 'string', 'max:40', 'regex:/^[a-z0-9_-]+$/', 'distinct'],
            'features.*.label' => ['required', 'string', 'max:80'],
            'packages' => ['present', 'array', 'max:8'],
            'packages.*.id' => ['nullable', 'integer'],
            'packages.*.name' => ['required', 'string', 'max:80', 'distinct:ignore_case'],
            'packages.*.description' => ['nullable', 'string', 'max:300'],
            'packages.*.price' => ['required', 'integer', 'min:0', 'max:10000000000'],
            'packages.*.duration_minutes' => ['required', 'integer', 'min:15', 'max:1440'],
            'packages.*.is_active' => ['boolean'],
            'packages.*.features' => ['nullable', 'array'],
            'packages.*.features.*' => ['nullable', function (string $attribute, mixed $value, \Closure $fail) {
                if (! is_bool($value) && ! (is_string($value) && mb_strlen($value) <= 40)) {
                    $fail('Each cell is a tick, a dash or up to 40 characters of text.');
                }
            }],
        ], [
            'packages.*.name.required' => 'Give every package a name.',
            'packages.*.name.distinct' => 'Two packages have the same name.',
            'packages.*.duration_minutes.min' => 'A package lasts at least 15 minutes.',
            'features.*.label.required' => 'Give every row a name.',
        ]);

        $rows = collect($validated['features'])->map(fn (array $row) => ['key' => $row['key'], 'label' => trim($row['label'])])->values();
        $keys = $rows->pluck('key')->all();

        DB::transaction(function () use ($space, $validated, $rows, $keys) {
            $space->update(['package_features' => $rows->all()]);

            $existing = $space->packages()->get()->keyBy('id');
            $kept = [];
            foreach (array_values($validated['packages']) as $index => $data) {
                $attributes = [
                    'name' => trim($data['name']),
                    'description' => filled($data['description'] ?? null) ? trim($data['description']) : null,
                    'price' => $data['price'],
                    'duration_minutes' => $data['duration_minutes'],
                    'is_active' => $data['is_active'] ?? true,
                    'features' => $this->cells($data['features'] ?? [], $keys),
                    'sort_order' => $index,
                ];
                $package = isset($data['id']) ? $existing->get((int) $data['id']) : null;
                $package ? $package->update($attributes) : $package = $space->packages()->create($attributes);
                $kept[] = $package->id;
            }
            $space->packages()->whereNotIn('id', $kept)->delete();
        });

        return $this->present($space->refresh());
    }

    /**
     * Keeps only cells for rows that exist: ticks as true, text trimmed; dashes and blanks dropped.
     *
     * @param  array<string, mixed>  $cells
     * @param  list<string>  $keys
     * @return array<string, true|string>
     */
    private function cells(array $cells, array $keys): array
    {
        $kept = [];
        foreach ($keys as $key) {
            $value = $cells[$key] ?? null;
            if ($value === true) {
                $kept[$key] = true;
            } elseif (is_string($value) && trim($value) !== '') {
                $kept[$key] = trim($value);
            }
        }

        return $kept;
    }

    private function present(Space $space): JsonResponse
    {
        return response()->json(['data' => [
            'features' => $space->package_features ?? [],
            'packages' => SpacePackageResource::collection($space->packages()->get()),
        ]]);
    }
}
