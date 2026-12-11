<?php

namespace App\Http\Controllers\Api\V1\Admin;

use App\Http\Controllers\Controller;
use App\Http\Resources\VisitorResource;
use App\Models\User;
use App\Models\Visitor;
use App\Workspace\Visitors;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Front desk: the day's expected guests, signing them in (the member is told) and out, and walk-ins.
 */
class VisitorController extends Controller
{
    public function __construct(private Visitors $visitors) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $validated = $request->validate([
            'date' => ['nullable', 'date_format:Y-m-d'],
            'search' => ['nullable', 'string', 'max:100'],
        ]);
        $date = $validated['date'] ?? CarbonImmutable::now((string) config('app.display_timezone'))->toDateString();
        $search = trim((string) ($validated['search'] ?? ''));

        $visitors = Visitor::query()
            ->whereDate('visit_date', $date)
            ->notCancelled()
            ->when($search !== '', fn ($query) => $query->where(fn ($inner) => $inner
                ->where('code', strtoupper($search))
                ->orWhere('name', 'like', "%{$search}%")
                ->orWhere('phone', 'like', "%{$search}%")
                ->orWhereHas('host', fn ($host) => $host->where('name', 'like', "%{$search}%"))))
            ->with(['host', 'location', 'signedInBy'])
            // Still expected first, then those here, then those who left.
            ->orderByRaw('case when arrived_at is null then 0 when left_at is null then 1 else 2 end')
            ->orderBy('name')
            ->get();

        return VisitorResource::collection($visitors)->additional(['date' => $date]);
    }

    /**
     * Members to sign a walk-in guest in for, by name, email or phone.
     */
    public function hosts(Request $request): JsonResponse
    {
        $validated = $request->validate(['search' => ['required', 'string', 'min:2', 'max:100']]);
        $term = '%'.str_replace(['%', '_'], ['\\%', '\\_'], trim($validated['search'])).'%';
        $digits = preg_replace('/\D/', '', $validated['search']);

        $members = User::query()
            ->where('type', User::TYPE_CUSTOMER)
            ->where(fn (Builder $match) => $match
                ->where('name', 'like', $term)
                ->orWhere('email', 'like', $term)
                ->when(strlen($digits) >= 4, fn (Builder $phone) => $phone->orWhere('phone', 'like', '%'.substr($digits, -10).'%')))
            ->orderBy('name')
            ->limit(8)
            ->get(['id', 'name', 'email', 'phone']);

        return response()->json(['data' => $members]);
    }

    /**
     * A guest who turned up unannounced: registered for the member and signed in at once.
     */
    public function store(Request $request): VisitorResource
    {
        $validated = $request->validate(Visitors::rules() + ['host_id' => ['required', 'integer', 'exists:users,id']]);
        $host = User::findOrFail($validated['host_id']);

        $visitor = $this->visitors->register($host, $validated, $request->user());

        return $this->present($this->visitors->signIn($visitor, $request->user()));
    }

    public function signIn(Request $request, Visitor $visitor): VisitorResource
    {
        return $this->present($this->visitors->signIn($visitor, $request->user()));
    }

    public function signOut(Visitor $visitor): VisitorResource
    {
        return $this->present($this->visitors->signOut($visitor));
    }

    private function present(Visitor $visitor): VisitorResource
    {
        return new VisitorResource($visitor->load(['host', 'location', 'signedInBy']));
    }
}
