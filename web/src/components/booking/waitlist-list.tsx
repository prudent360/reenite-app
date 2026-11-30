"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { leaveWaitlist } from "@/lib/actions/growth";
import type { WaitlistEntry } from "@/lib/types";
import { Badge, Card } from "@/components/ui/card";
import { Button, ButtonLink } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { formatWhen } from "@/lib/booking-format";

export function WaitlistList({ entries }: { entries: WaitlistEntry[] }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [, startTransition] = useTransition();

  function leave(id: number) {
    setBusy(id);
    startTransition(async () => {
      const result = await leaveWaitlist(id);
      setBusy(null);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "That didn't work.");
    });
  }

  return (
    <Card className="max-w-3xl">
      <ul className="divide-y divide-border">
        {entries.map((entry) => (
          <li key={entry.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="min-w-0">
              <p className="font-semibold text-foreground">
                {entry.space_name} <span className="font-normal text-muted">· {entry.location_name}</span>
              </p>
              <p className="text-sm text-muted">
                {formatWhen(entry)} · {entry.seats} {entry.seats === 1 ? "person" : "people"}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {entry.status === "notified" ? <Badge tone="success">A spot opened up</Badge> : <Badge>Waiting</Badge>}
              {entry.status === "notified" && (
                <ButtonLink href={`/dashboard/workspace/book/${entry.space_slug}?date=${entry.date}`} size="sm">
                  Book now
                </ButtonLink>
              )}
              <Button size="sm" variant="ghost" onClick={() => leave(entry.id)} disabled={busy === entry.id}>
                {busy === entry.id ? <DotLoader label="Leaving" /> : "Leave"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
