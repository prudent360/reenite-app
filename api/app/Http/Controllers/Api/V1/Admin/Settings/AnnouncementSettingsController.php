<?php

namespace App\Http\Controllers\Api\V1\Admin\Settings;

use App\Http\Controllers\Api\V1\AnnouncementController;
use App\Http\Controllers\Controller;
use App\Models\Announcement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Admin > Settings > Announcements: write, schedule, switch on and off.
 */
class AnnouncementSettingsController extends Controller
{
    public function index(): JsonResponse
    {
        $items = Announcement::query()->with('creator')->latest()->get();

        return response()->json(['data' => $items->map(fn (Announcement $item) => $this->present($item))->values()]);
    }

    public function store(Request $request): JsonResponse
    {
        $item = Announcement::create($this->validated($request) + ['created_by' => $request->user()->id]);

        return response()->json(['data' => $this->present($item->load('creator')), 'message' => 'Announcement saved.'], 201);
    }

    public function update(Request $request, Announcement $announcement): JsonResponse
    {
        $announcement->update($this->validated($request));

        return response()->json(['data' => $this->present($announcement->load('creator')), 'message' => 'Announcement saved.']);
    }

    public function destroy(Announcement $announcement): JsonResponse
    {
        $announcement->delete();

        return response()->json(['message' => 'Announcement deleted.']);
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request): array
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:120'],
            'body' => ['nullable', 'string', 'max:1000'],
            'style' => ['required', Rule::in(Announcement::STYLES)],
            'tone' => ['required', Rule::in(Announcement::TONES)],
            'placement' => ['required', Rule::in(Announcement::PLACEMENTS)],
            'link_url' => ['nullable', 'string', 'max:255', 'regex:/^(https?:\/\/|\/)/'],
            'link_text' => ['nullable', 'required_with:link_url', 'string', 'max:40'],
            'is_active' => ['required', 'boolean'],
            'starts_at' => ['nullable', 'date'],
            'ends_at' => ['nullable', 'date', 'after:starts_at'],
        ], [
            'link_url.regex' => 'Use a full web address (https://...) or a page on this site starting with /.',
            'link_text.required_with' => 'Add the button text, e.g. "Book now".',
            'ends_at.after' => 'The end must be after the start.',
        ]);

        return $validated;
    }

    /**
     * @return array<string, mixed>
     */
    private function present(Announcement $item): array
    {
        return AnnouncementController::present($item) + [
            'is_active' => $item->is_active,
            'starts_at' => $item->starts_at?->toIso8601String(),
            'ends_at' => $item->ends_at?->toIso8601String(),
            'status' => $item->status(),
            'created_by' => $item->creator?->name,
            'updated_at' => $item->updated_at?->toIso8601String(),
        ];
    }
}
