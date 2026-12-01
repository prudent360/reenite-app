"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { cancelBookRequest } from "@/lib/actions/library";
import type { BookLoan } from "@/lib/types";
import { Badge, Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/utils";

/** A customer's requested, borrowed and recently returned books. */
export function MyLoans({ loans, loanDays }: { loans: BookLoan[]; loanDays: number }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [, startTransition] = useTransition();
  if (loans.length === 0) return null;

  function cancel(id: number) {
    setBusy(id);
    startTransition(async () => {
      const result = await cancelBookRequest(id);
      setBusy(null);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "Couldn't cancel.");
    });
  }

  return (
    <Card>
      <CardHeader title="My books" description={`Pick up requested books at the front desk. You can keep a book for ${loanDays} days.`} />
      <ul className="divide-y divide-border">
        {loans.map((loan) => (
          <li key={loan.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{loan.book.title}</p>
              <p className="text-sm text-muted">
                {loan.book.author}
                {loan.status === "requested" && ` · Requested ${formatDate(loan.requested_at)}`}
                {loan.status === "collected" && ` · Due back ${formatDate(loan.due_on)}`}
                {loan.status === "returned" && ` · Returned ${formatDate(loan.returned_at)}`}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {loan.status === "requested" && <Badge tone="warning">Ready to collect</Badge>}
              {loan.status === "collected" && (loan.overdue ? <Badge tone="danger">Overdue</Badge> : <Badge tone="success">Borrowed</Badge>)}
              {loan.status === "returned" && <Badge>Returned</Badge>}
              {loan.status === "cancelled" && <Badge>Cancelled</Badge>}
              {loan.status === "requested" && (
                <Button size="sm" variant="ghost" onClick={() => cancel(loan.id)} disabled={busy === loan.id}>
                  Cancel
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
