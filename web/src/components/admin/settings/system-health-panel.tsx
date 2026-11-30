"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, CircleCheck, CircleDashed, RefreshCw, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { clearFailedJobs, retryFailedJobs } from "@/lib/actions/settings";
import type { HealthCheck, SystemHealth } from "@/lib/types";
import { Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { cn, formatDateTime } from "@/lib/utils";

const STATUS = {
  ok: { icon: CircleCheck, className: "text-success", label: "OK" },
  warning: { icon: TriangleAlert, className: "text-warning", label: "Needs attention" },
  danger: { icon: CircleAlert, className: "text-danger", label: "Problem" },
  off: { icon: CircleDashed, className: "text-muted", label: "Off" },
} satisfies Record<HealthCheck["status"], unknown>;

/** Scheduler, queue, failed jobs, backups, error tracking, SMS credit and disk space at a glance. */
export function SystemHealthPanel({ health }: { health: SystemHealth }) {
  const router = useRouter();
  const [refreshing, startRefresh] = useTransition();
  const [working, startWork] = useTransition();
  const problems = health.checks.filter((check) => check.status === "danger" || check.status === "warning").length;

  function act(call: typeof retryFailedJobs) {
    startWork(async () => {
      const result = await call();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "That didn't work.");
    });
  }

  return (
    <div className="max-w-4xl space-y-6">
      <Card>
        <CardHeader
          title={problems === 0 ? "Everything is running" : `${problems} ${problems === 1 ? "thing needs" : "things need"} attention`}
          description={`Checked ${formatDateTime(health.checked_at)}.`}
          action={
            <Button size="sm" variant="outline" onClick={() => startRefresh(() => router.refresh())} disabled={refreshing}>
              {refreshing ? <DotLoader label="Checking" /> : <><RefreshCw className="size-4" /> Check again</>}
            </Button>
          }
        />
        <ul className="divide-y divide-border">
          {health.checks.map((check) => {
            const status = STATUS[check.status];
            const Icon = status.icon;
            return (
              <li key={check.key} className="flex items-start gap-3 px-5 py-4 sm:px-6">
                <Icon className={cn("mt-0.5 size-5 shrink-0", status.className)} aria-label={status.label} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <p className="font-semibold text-foreground">{check.label}</p>
                    <p className={cn("text-sm", check.status === "ok" ? "text-muted" : status.className)}>{check.summary}</p>
                  </div>
                  {check.detail && check.status !== "ok" && <p className="mt-1 text-[13px] text-muted">{check.detail}</p>}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {health.failed_jobs.length > 0 && (
        <Card>
          <CardHeader
            title="Recent failed jobs"
            description="Usually an email or text that couldn't be sent. Fix the cause (mail settings, SMS credit), then retry."
            action={
              <div className="flex gap-2">
                <Button size="sm" onClick={() => act(retryFailedJobs)} disabled={working}>
                  Retry all
                </Button>
                <Button size="sm" variant="ghost" onClick={() => window.confirm("Delete all failed jobs? They won't be retried.") && act(clearFailedJobs)} disabled={working}>
                  Clear
                </Button>
              </div>
            }
          />
          <ul className="divide-y divide-border">
            {health.failed_jobs.map((job) => (
              <li key={job.id} className="px-5 py-3 sm:px-6">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <p className="font-mono text-sm font-semibold text-foreground">{job.job}</p>
                  <p className="text-xs text-muted">{formatDateTime(job.failed_at)}</p>
                </div>
                <p className="mt-0.5 line-clamp-2 break-all text-[13px] text-muted">{job.error}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
