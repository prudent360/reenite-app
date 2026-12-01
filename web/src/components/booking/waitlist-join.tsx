"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { BellRing, CircleCheck } from "lucide-react";
import { joinWaitlist } from "@/lib/actions/growth";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { formatTime } from "@/lib/workspace";

const toMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};
const toClock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/**
 * "Join the waitlist" for a time that's taken. We email (and text) them if it frees up.
 * Guests are asked to sign in, since we need an account to tell them.
 */
export function WaitlistJoin({
  spaceSlug,
  date,
  opens,
  closes,
  seats,
  durationMinutes,
  signedIn,
  compact = false,
}: {
  spaceSlug: string;
  date: string;
  opens: string;
  closes: string;
  seats: number;
  durationMinutes: number;
  signedIn: boolean;
  /** Shown under a grid of free times: starts as a small link. */
  compact?: boolean;
}) {
  const open = toMinutes(opens);
  const close = toMinutes(closes);
  // Every 15 minutes, matching the start times the booking form offers.
  const options = Array.from({ length: Math.max(0, Math.floor((close - open) / 15) + 1) }, (_, index) => open + index * 15);
  const [expanded, setExpanded] = useState(!compact);
  const [start, setStart] = useState(open);
  const [end, setEnd] = useState(Math.min(close, open + Math.max(60, durationMinutes)));
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (done) {
    return (
      <p className="mt-4 flex items-start gap-2 rounded-xl bg-success-soft px-3 py-2.5 text-sm text-success">
        <CircleCheck className="mt-0.5 size-4 shrink-0" /> {done}{" "}
        <Link href="/dashboard/workspace/waitlist" className="font-semibold underline">
          See your waitlist
        </Link>
      </p>
    );
  }

  if (!expanded) {
    return (
      <button type="button" onClick={() => setExpanded(true)} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:underline">
        <BellRing className="size-4" /> The time you want is taken? Join the waitlist
      </button>
    );
  }

  if (!signedIn) {
    return (
      <p className="mt-4 text-sm text-muted">
        <BellRing className="mr-1 inline size-4 text-brand-500" />
        <Link href={`/login?${new URLSearchParams({ next: `/dashboard/workspace/book/${spaceSlug}?date=${date}` })}`} className="font-semibold text-brand-600 hover:underline">
          Sign in
        </Link>{" "}
        to join the waitlist, and we&apos;ll tell you if a spot opens up.
      </p>
    );
  }

  function join() {
    startTransition(async () => {
      const result = await joinWaitlist({ space: spaceSlug, date, start_time: toClock(start), end_time: toClock(end), seats });
      if (result.ok) {
        setDone(result.message ?? "You're on the waitlist.");
      } else {
        setError(result.errors?.start_time?.[0] ?? result.errors?.end_time?.[0] ?? result.message ?? "Couldn't join the waitlist.");
      }
    });
  }

  const select = "h-10 rounded-xl border border-border bg-surface px-3 text-sm text-foreground focus:border-brand-500 focus:outline-none";

  return (
    <div className="mt-4 rounded-xl border border-dashed border-brand-500/40 bg-brand-500/5 p-4">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <BellRing className="size-4 text-brand-500" /> Join the waitlist
      </p>
      <p className="mt-1 text-[13px] text-muted">If a booking for this time is cancelled, we&apos;ll email you (and text you, if you&apos;ve added your phone). First to book gets it.</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="space-y-1 text-[13px] text-muted">
          <span className="block">From</span>
          <select value={start} onChange={(event) => setStart(Number(event.target.value))} className={select}>
            {options.slice(0, -1).map((minutes) => (
              <option key={minutes} value={minutes}>
                {formatTime(toClock(minutes))}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-[13px] text-muted">
          <span className="block">To</span>
          <select value={end} onChange={(event) => setEnd(Number(event.target.value))} className={select}>
            {options
              .filter((minutes) => minutes > start)
              .map((minutes) => (
                <option key={minutes} value={minutes}>
                  {formatTime(toClock(minutes))}
                </option>
              ))}
          </select>
        </label>
        <Button type="button" size="sm" className="h-10" onClick={join} disabled={pending || end <= start}>
          {pending ? <DotLoader className="text-current" label="Joining" /> : "Notify me"}
        </Button>
      </div>
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
