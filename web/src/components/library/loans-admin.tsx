"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { updateLoan } from "@/lib/actions/library";
import type { BookLoan } from "@/lib/types";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { cn, formatDate } from "@/lib/utils";

type Status = "requested" | "out" | "overdue" | "history";

/** Front desk: hand over requested books, take them back, chase overdue ones. */
export function LoansAdmin({ loans, counts, status }: { loans: BookLoan[]; counts: Record<"requested" | "out" | "overdue", number>; status: Status }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [, startTransition] = useTransition();

  function act(loan: BookLoan, action: "collect" | "return" | "cancel") {
    if (action === "cancel" && !window.confirm(`Cancel ${loan.customer?.name}'s request for ${loan.book.title}?`)) return;
    setBusy(loan.id);
    startTransition(async () => {
      const result = await updateLoan(loan.id, action);
      setBusy(null);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "That didn't work.");
    });
  }

  const filters: { key: Status; label: string; count?: number }[] = [
    { key: "requested", label: "To hand over", count: counts.requested },
    { key: "out", label: "Out on loan", count: counts.out },
    { key: "overdue", label: "Overdue", count: counts.overdue },
    { key: "history", label: "History" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {filters.map((filter) => (
          <Link
            key={filter.key}
            href={`/admin/library?status=${filter.key}`}
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium",
              status === filter.key ? "border-navy-900 bg-navy-900 text-white" : "border-border bg-surface text-foreground hover:border-brand-500",
            )}
          >
            {filter.label}
            {filter.count !== undefined && filter.count > 0 && (
              <span className={cn("rounded-full px-1.5 text-xs", filter.key === "overdue" ? "bg-danger text-white" : status === filter.key ? "bg-white/20" : "bg-surface-muted")}>{filter.count}</span>
            )}
          </Link>
        ))}
      </div>

      {loans.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted">
          {status === "requested" ? "No books waiting to be handed over." : status === "overdue" ? "Nothing overdue." : "Nothing here yet."}
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {loans.map((loan) => (
              <li key={loan.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-foreground">
                    {loan.book.title} <span className="font-normal text-muted">· {loan.book.author}</span>
                  </p>
                  <p className="text-sm text-muted">
                    {loan.customer && (
                      <Link href={`/admin/customers/${loan.customer.id}`} className="font-medium text-foreground hover:text-brand-600">
                        {loan.customer.name}
                      </Link>
                    )}
                    {loan.customer?.phone && ` · ${loan.customer.phone}`}
                    {loan.status === "requested" && ` · Requested ${formatDate(loan.requested_at)}`}
                    {loan.status === "collected" && ` · Due back ${formatDate(loan.due_on)}`}
                    {loan.status === "returned" && ` · Returned ${formatDate(loan.returned_at)}`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {loan.overdue && <Badge tone="danger">Overdue</Badge>}
                  {loan.status === "cancelled" && <Badge>Cancelled</Badge>}
                  {loan.status === "returned" && <Badge>Returned</Badge>}
                  {busy === loan.id ? (
                    <DotLoader label="Saving" />
                  ) : loan.status === "requested" ? (
                    <>
                      <Button size="sm" onClick={() => act(loan, "collect")}>
                        Hand over
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => act(loan, "cancel")}>
                        Cancel
                      </Button>
                    </>
                  ) : loan.status === "collected" ? (
                    <Button size="sm" variant="outline" onClick={() => act(loan, "return")}>
                      Mark returned
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
