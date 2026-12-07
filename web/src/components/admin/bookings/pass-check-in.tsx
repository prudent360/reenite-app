"use client";

import { useEffect, useState, useTransition } from "react";
import { AlertCircle, CircleCheck, Search, Ticket } from "lucide-react";
import { Alert } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { checkInWithPass, findPassHolders } from "@/lib/actions/bookings";
import type { PassHolder } from "@/lib/types";
import { formatDate } from "@/lib/utils";

/**
 * Front desk: a pass holder walked in without booking. Find them by name, email or phone, then one
 * tap books the rest of today on their pass (one visit) and checks them in.
 */
export function PassCheckIn() {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<PassHolder[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [, startTransition] = useTransition();

  useEffect(() => {
    const term = search.trim();
    if (term.length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearching(true);
      const found = await findPassHolders(term);
      if (!cancelled) {
        setResults(found);
        setSearching(false);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [search]);

  function checkIn(pass: PassHolder) {
    setPendingId(pass.id);
    startTransition(async () => {
      const response = await checkInWithPass(pass.id);
      setPendingId(null);
      setResult({ ok: response.ok === true, message: response.message ?? (response.ok ? "Checked in." : "Couldn't check in.") });
      if (response.ok) {
        setSearch("");
        setResults(null);
      }
    });
  }

  const shown = search.trim().length >= 2 ? results : null;

  return (
    <div className="mt-5 border-t border-border pt-5">
      <label className="block space-y-1.5">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <Ticket className="size-4 text-brand-500" /> Walk-in with a pass
        </span>
        <span className="block text-xs text-muted">No booking? Find them and check in on their pass. It uses one visit for today.</span>
        <span className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setResult(null);
            }}
            placeholder="Name, email or phone"
            autoComplete="off"
            className="h-11 w-full rounded-xl border border-border bg-surface pr-3 pl-9 text-foreground placeholder:text-sm focus:border-brand-500 focus:outline-none"
          />
        </span>
      </label>

      {searching && <DotLoader className="mt-3 text-brand-500" label="Searching" />}
      {!searching && shown && shown.length === 0 && <p className="mt-3 text-sm text-muted">No one with an active pass matches that.</p>}
      {!searching && shown && shown.length > 0 && (
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border">
          {shown.map((pass) => (
            <li key={pass.id} className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground" data-private>{pass.customer.name}</p>
                <p className="truncate text-sm text-muted">{[pass.customer.phone, pass.customer.email].filter(Boolean).join(" · ")}</p>
                <p className="mt-0.5 text-sm text-foreground">
                  {pass.name}: {pass.credits_left} of {pass.credits} {pass.credit_type === "hours" ? "hours" : "visits"} left
                  {pass.ends_at && <span className="text-muted"> · until {formatDate(pass.ends_at)}</span>}
                </p>
              </div>
              <Button type="button" onClick={() => checkIn(pass)} disabled={pendingId !== null || pass.credits_left < 1} className="shrink-0">
                {pendingId === pass.id ? <DotLoader className="text-current" label="Checking in" /> : "Check in with pass"}
              </Button>
            </li>
          ))}
        </ul>
      )}

      {result && (
        <Alert tone={result.ok ? "success" : "danger"} icon={result.ok ? CircleCheck : AlertCircle} className="mt-4">
          <span data-private>{result.message}</span>
        </Alert>
      )}
    </div>
  );
}
