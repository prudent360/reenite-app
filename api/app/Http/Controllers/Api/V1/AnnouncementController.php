<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Announcement;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * The announcements showing right now on the public website or the customer dashboard.
 */
class AnnouncementController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $validated = $request->validate(['where' => ['required', Rule::in(['site', 'dashboard'])]]);

        $announcements = Announcement::query()->live()->shownOn($validated['where'])->latest()->limit(5)->get();

        return response()->json(['data' => $announcements->map(fn (Announcement $item) => self::present($item))->values()]);
    }

    /**
     * @return array<string, mixed>
     */
    public static function present(Announcement $item): array
    {
        return [
            'id' => $item->id,
            'title' => $item->title,
            'body' => $item->body,
            'style' => $item->style,
            'tone' => $item->tone,
            'placement' => $item->placement,
            'link_url' => $item->link_url,
            'link_text' => $item->link_text,
            // Changes when the announcement is edited, so an edited one shows again to people who closed it.
            'version' => (string) $item->updated_at?->timestamp,
        ];
    }
}
