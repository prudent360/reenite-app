<?php

namespace App\Http\Controllers\Api\V1\Admin\Settings;

use App\Http\Controllers\Controller;
use App\Support\SystemHealth;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;

/**
 * Admin > Settings > System health: scheduler, queue, backups, error tracking and SMS credit at a glance.
 */
class SystemHealthController extends Controller
{
    public function show(SystemHealth $health): JsonResponse
    {
        return response()->json(['data' => [
            'checks' => $health->checks(),
            'failed_jobs' => $health->recentFailures(),
            'checked_at' => now()->toIso8601String(),
        ]]);
    }

    /**
     * Puts every failed job back on the queue, e.g. after topping up SMS credit or fixing mail settings.
     */
    public function retryFailed(): JsonResponse
    {
        $count = DB::table('failed_jobs')->count();
        if ($count > 0) {
            Artisan::call('queue:retry', ['id' => ['all']]);
        }

        return response()->json(['message' => $count === 0 ? 'There are no failed jobs to retry.' : "{$count} failed ".($count === 1 ? 'job' : 'jobs').' put back on the queue.']);
    }

    public function forgetFailed(): JsonResponse
    {
        Artisan::call('queue:flush');

        return response()->json(['message' => 'Failed jobs cleared.']);
    }
}
