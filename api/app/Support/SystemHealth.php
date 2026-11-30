<?php

namespace App\Support;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * The checks on Admin > Settings > System health. On shared hosting the scheduler and queue run
 * from cron, so a stopped cron job only shows up here: reminders, renewals and emails quietly stop.
 */
class SystemHealth
{
    public const HEARTBEAT_KEY = 'health.scheduler_heartbeat';

    public function __construct(private Sms $sms) {}

    /**
     * Called by the scheduler every minute.
     */
    public static function beat(): void
    {
        Cache::forever(self::HEARTBEAT_KEY, now()->timestamp);
    }

    /**
     * @return list<array{key: string, label: string, status: 'ok'|'warning'|'danger'|'off', summary: string, detail: ?string}>
     */
    public function checks(): array
    {
        return [$this->scheduler(), $this->queue(), $this->failedJobs(), $this->backups(), $this->errorTracking(), $this->smsBalance(), $this->disk()];
    }

    /**
     * The latest failed jobs, newest first, without their payloads (they can hold personal data).
     *
     * @return list<array{id: int, job: string, error: string, failed_at: string}>
     */
    public function recentFailures(int $limit = 10): array
    {
        return DB::table('failed_jobs')->orderByDesc('id')->limit($limit)->get()->map(fn (object $row) => [
            'id' => (int) $row->id,
            'job' => class_basename((string) (json_decode((string) $row->payload, true)['displayName'] ?? 'Unknown job')),
            'error' => strtok((string) $row->exception, "\n") ?: 'No message',
            'failed_at' => Carbon::parse($row->failed_at)->toIso8601String(),
        ])->all();
    }

    private function scheduler(): array
    {
        $last = Cache::get(self::HEARTBEAT_KEY);
        if ($last === null) {
            return $this->check('scheduler', 'Scheduled tasks', 'danger', "The scheduler hasn't run yet.", 'Add the cron job: * * * * * php artisan schedule:run. Reminders, renewals and queued emails depend on it.');
        }
        $minutes = (int) floor((now()->timestamp - (int) $last) / 60);

        return $minutes <= 3
            ? $this->check('scheduler', 'Scheduled tasks', 'ok', 'Running. Last ran '.($minutes === 0 ? 'under a minute' : "{$minutes} min").' ago.')
            : $this->check('scheduler', 'Scheduled tasks', 'danger', "Stopped. Last ran {$this->ago((int) $last)}.", 'Check the cron job in hPanel. Reminders, renewals and queued emails wait until it runs again.');
    }

    private function queue(): array
    {
        if (config('queue.default') === 'sync') {
            return $this->check('queue', 'Email and job queue', 'ok', 'Jobs run straight away (sync queue).');
        }
        $waiting = DB::table('jobs')->count();
        $oldest = DB::table('jobs')->min('created_at');
        $minutes = $oldest ? (int) floor((now()->timestamp - (int) $oldest) / 60) : 0;

        if ($waiting === 0) {
            return $this->check('queue', 'Email and job queue', 'ok', 'Nothing waiting.');
        }

        return $minutes >= 10
            ? $this->check('queue', 'Email and job queue', 'danger', "{$waiting} waiting, the oldest for {$minutes} min.", 'The queue worker may have stopped. Emails and texts are delayed until it runs.')
            : $this->check('queue', 'Email and job queue', 'ok', "{$waiting} waiting to send.");
    }

    private function failedJobs(): array
    {
        $recent = DB::table('failed_jobs')->where('failed_at', '>=', now()->subDay())->count();
        $total = DB::table('failed_jobs')->count();

        if ($total === 0) {
            return $this->check('failed_jobs', 'Failed jobs', 'ok', 'None.');
        }

        return $this->check('failed_jobs', 'Failed jobs', $recent > 0 ? 'warning' : 'ok', "{$recent} in the last 24 hours, {$total} kept in total.", 'Usually an email or text that could not be sent. Retry them below once the cause is fixed.');
    }

    private function backups(): array
    {
        $files = glob(storage_path('app/private/backups/*')) ?: [];
        $latest = collect($files)->map(fn (string $file) => (int) filemtime($file))->max();

        if (! $latest) {
            return $this->check('backups', 'Backups', 'warning', 'No backups found yet.', 'Backups run nightly at 2am Lagos time once the scheduler is running.');
        }
        $hours = (now()->timestamp - $latest) / 3600;

        return $hours <= 30
            ? $this->check('backups', 'Backups', 'ok', "Last backup {$this->ago($latest)}.")
            : $this->check('backups', 'Backups', 'danger', "Last backup {$this->ago($latest)}.", 'The nightly backup has not run. Check the scheduler and the storage space.');
    }

    private function errorTracking(): array
    {
        return filled(config('sentry.dsn'))
            ? $this->check('sentry', 'Error tracking', 'ok', 'Errors are reported to Sentry.')
            : $this->check('sentry', 'Error tracking', 'off', 'Off.', 'Set SENTRY_LARAVEL_DSN in the API environment to be told about errors as they happen.');
    }

    private function smsBalance(): array
    {
        if (! $this->sms->isConfigured()) {
            return $this->check('sms', 'SMS balance', 'off', 'SMS is off.');
        }
        try {
            $balance = Cache::remember('health.sms_balance', now()->addMinutes(10), fn () => $this->sms->balance());
        } catch (SmsException|ConnectionException $exception) {
            return $this->check('sms', 'SMS balance', 'warning', "Couldn't read the balance.", $exception->getMessage());
        }
        $naira = '₦'.number_format((float) ($balance['total'] ?? 0), 2);

        return ($balance['total'] ?? 0) < (float) config('services.bulksms.low_balance')
            ? $this->check('sms', 'SMS balance', 'warning', "{$naira} left. Top up soon.", 'Texts stop when the wallet is empty. Emails still go out.')
            : $this->check('sms', 'SMS balance', 'ok', "{$naira} left.");
    }

    private function disk(): array
    {
        $free = @disk_free_space(storage_path());
        $total = @disk_total_space(storage_path());
        if (! $free || ! $total) {
            return $this->check('disk', 'Storage space', 'off', "Couldn't read the free space.");
        }
        $percent = (int) round($free / $total * 100);
        $summary = number_format($free / 1024 ** 3, 1)." GB free ({$percent}%).";

        return $percent < 10
            ? $this->check('disk', 'Storage space', 'danger', $summary, 'Uploads and backups fail when the disk is full.')
            : $this->check('disk', 'Storage space', 'ok', $summary);
    }

    private function ago(int $timestamp): string
    {
        return Carbon::createFromTimestamp($timestamp)->diffForHumans();
    }

    /**
     * @param  'ok'|'warning'|'danger'|'off'  $status
     * @return array{key: string, label: string, status: 'ok'|'warning'|'danger'|'off', summary: string, detail: ?string}
     */
    private function check(string $key, string $label, string $status, string $summary, ?string $detail = null): array
    {
        return compact('key', 'label', 'status', 'summary', 'detail');
    }
}
