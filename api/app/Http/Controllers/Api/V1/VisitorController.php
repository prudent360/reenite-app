<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\VisitorResource;
use App\Models\Location;
use App\Models\Visitor;
use App\Workspace\Visitors;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * A member's guests: register who's coming, share their pass, cancel. Plus the public pass page.
 */
class VisitorController extends Controller
{
    public function __construct(private Visitors $visitors) {}

    /**
     * Upcoming visits first, then the last 30 days.
     */
    public function index(Request $request): AnonymousResourceCollection
    {
        $today = CarbonImmutable::now((string) config('app.display_timezone'));

        $visitors = Visitor::query()
            ->where('user_id', $request->user()->id)
            ->whereDate('visit_date', '>=', $today->subDays(30)->toDateString())
            ->with('location')
            ->orderByDesc('visit_date')
            ->orderByDesc('id')
            ->get();

        return VisitorResource::collection($visitors)->additional([
            'locations' => Location::active()->ordered()->get(['id', 'name']),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate(Visitors::rules() + ['visit_date' => ['required', 'date_format:Y-m-d']]);

        return (new VisitorResource($this->visitors->register($request->user(), $validated)->load('location')))->response()->setStatusCode(201);
    }

    public function cancel(Request $request, Visitor $visitor): VisitorResource
    {
        abort_unless($visitor->user_id === $request->user()->id, 404);

        return new VisitorResource($this->visitors->cancel($visitor)->load('location'));
    }

    /**
     * The pass the guest opens from the link the member shared. Only what the desk needs.
     */
    public function pass(string $token): JsonResponse
    {
        $visitor = Visitor::query()->where('token', $token)->with(['host', 'location'])->firstOrFail();

        return response()->json(['data' => [
            'name' => $visitor->name,
            'visit_date' => $visitor->visit_date->toDateString(),
            'code' => $visitor->code,
            'status' => $visitor->status(),
            'host_name' => $visitor->host->name,
            'location' => $visitor->location ? [
                'name' => $visitor->location->name,
                'address' => trim($visitor->location->address.', '.$visitor->location->city, ', '),
            ] : null,
        ]]);
    }
}
