"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Search, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { searchCustomers } from "@/lib/actions/finance";
import { removeSeatHold, reserveSeat } from "@/lib/actions/seat-holds";
import type { SeatHoldsPage } from "@/lib/types";
import { FloorPlan, usesFloorPlan } from "@/components/booking/floor-plan";
import { Badge, Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { TextField } from "@/components/ui/form";
import { cn, formatDate } from "@/lib/utils";

type Customer = { id: number; name: string; email: string };

/** Pick a seat on the plan, choose who it's for and for how long, and see every reservation. */
export function SeatHoldsManager({ page }: { page: SeatHoldsPage }) {
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const [seatId, setSeatId] = useState<number | null>(null);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Customer[]>([]);
  const [note, setNote] = useState("");
  const [startsOn, setStartsOn] = useState(today);
  const [endsOn, setEndsOn] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, startSaving] = useTransition();
  const [removing, setRemoving] = useState<number | null>(null);
  const [, startRemoving] = useTransition();

  // Customer search, a moment after typing stops.
  useEffect(() => {
    if (customer || query.trim().length < 2) return;
    const timer = window.setTimeout(async () => setResults(await searchCustomers(query)), 250);
    return () => window.clearTimeout(timer);
  }, [query, customer]);
  const shownResults = customer || query.trim().length < 2 ? [] : results;

  const seat = page.seats.find((item) => item.id === seatId);
  // Seats with a reservation can't be picked for another one here.
  const pickable = page.seats.map((item) => ({ ...item, available: item.available || item.id === seatId }));

  function save() {
    if (!seatId) return;
    startSaving(async () => {
      const result = await reserveSeat({ seat_id: seatId, user_id: customer?.id ?? null, note, starts_on: startsOn, ends_on: endsOn });
      setErrors(result.errors ?? {});
      if (result.ok) {
        toast.success(result.message);
        setSeatId(null);
        setCustomer(null);
        setQuery("");
        setNote("");
        setEndsOn("");
      } else {
        toast.error(result.message ?? Object.values(result.errors ?? {})[0]?.[0] ?? "Couldn't reserve the seat.");
      }
    });
  }

  function remove(id: number, label: string) {
    if (!window.confirm(`Remove the reservation on ${label}? Anyone can book it again.`)) return;
    setRemoving(id);
    startRemoving(async () => {
      const result = await removeSeatHold(id);
      setRemoving(null);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "Couldn't remove it.");
    });
  }

  return (
    <div className="space-y-6">
      {page.spaces.length > 1 && (
        <label className="flex items-center gap-3 text-sm">
          <span className="font-medium text-foreground">Space</span>
          <select
            value={page.space_id ?? ""}
            onChange={(event) => router.push(`/admin/workspace/reserved-seats?space=${event.target.value}`)}
            className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-foreground"
          >
            {page.spaces.map((space) => (
              <option key={space.id} value={space.id}>
                {space.name} · {space.location_name}
              </option>
            ))}
          </select>
        </label>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <Card>
          <CardHeader title="1. Choose a seat" description="Amber seats already have a reservation." />
          <div className="p-5 sm:p-6">
            {usesFloorPlan(page.seats) ? (
              <FloorPlan seats={pickable} picked={seatId ? [seatId] : []} onToggle={(id) => setSeatId(id === seatId ? null : id)} />
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {pickable.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!item.available}
                    aria-pressed={item.id === seatId}
                    onClick={() => setSeatId(item.id === seatId ? null : item.id)}
                    className={cn(
                      "rounded-xl border px-2 py-2.5 text-sm font-semibold text-white",
                      item.id === seatId ? "border-[#3f8a58] bg-[#4f9e68]" : item.available ? "border-[#24456b] bg-[#2f5480]" : "cursor-not-allowed border-[#cf9443] bg-[#e2a853]",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="2. Who and when" description={seat ? `Reserving ${seat.label}${seat.zone ? ` (${seat.zone})` : ""}.` : "Pick a seat on the plan first."} />
          <div className="space-y-4 p-5 sm:p-6">
            <div className="space-y-1.5">
              <span className="block text-sm font-medium text-foreground">Customer</span>
              {customer ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-border px-3 py-2">
                  <span className="min-w-0 text-sm">
                    <span className="block truncate font-semibold text-foreground" data-private>{customer.name}</span>
                    <span className="block truncate text-muted">{customer.email}</span>
                  </span>
                  <button type="button" onClick={() => setCustomer(null)} className="rounded-lg p-1 text-muted hover:bg-surface-muted" aria-label="Choose someone else">
                    <X className="size-4" />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search by name or email"
                    aria-label="Search customers"
                    className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-foreground focus:border-brand-500 focus:outline-none"
                  />
                  {shownResults.length > 0 && (
                    <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-xl border border-border bg-surface shadow-pop">
                      {shownResults.map((result) => (
                        <li key={result.id}>
                          <button type="button" onClick={() => setCustomer(result)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-surface-muted">
                            <UserRound className="size-4 shrink-0 text-muted" />
                            <span className="min-w-0">
                              <span className="block truncate font-medium text-foreground">{result.name}</span>
                              <span className="block truncate text-xs text-muted">{result.email}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              {errors.user_id && <p className="text-[13px] text-danger">{errors.user_id[0]}</p>}
            </div>
            <TextField
              label={customer ? "Note (optional)" : "Note"}
              name="note"
              value={note}
              maxLength={255}
              onChange={(event) => setNote(event.target.value)}
              error={errors.note}
              hint={customer ? "Staff only, e.g. monthly member." : "Without a customer, say who or what it's for, e.g. visiting board member."}
            />
            <div className="grid grid-cols-2 gap-3">
              <TextField label="From" name="starts_on" type="date" min={today} value={startsOn} onChange={(event) => setStartsOn(event.target.value)} error={errors.starts_on} />
              <TextField label="Until (optional)" name="ends_on" type="date" min={startsOn} value={endsOn} onChange={(event) => setEndsOn(event.target.value)} error={errors.ends_on} hint="Empty: until you remove it." />
            </div>
            {errors.seat_id && <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{errors.seat_id[0]}</p>}
            <Button className="w-full" onClick={save} disabled={saving || !seatId || (!customer && !note.trim())}>
              {saving ? <DotLoader className="text-current" label="Reserving" /> : seat ? `Reserve ${seat.label}` : "Reserve seat"}
            </Button>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader title="Current and upcoming reservations" description={`${page.holds.length} ${page.holds.length === 1 ? "reservation" : "reservations"}.`} />
        {page.holds.length === 0 ? (
          <p className="p-5 text-sm text-muted sm:p-6">No seats are reserved.</p>
        ) : (
          <ul className="divide-y divide-border">
            {page.holds.map((hold) => (
              <li key={hold.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="min-w-0">
                  <p className="font-semibold text-foreground">
                    {hold.seat.label} <span className="font-normal text-muted" data-private>· {hold.customer?.name ?? hold.note}</span>
                  </p>
                  <p className="text-sm text-muted">
                    {formatDate(hold.starts_on)} {hold.ends_on ? `to ${formatDate(hold.ends_on)}` : "until removed"}
                    {hold.customer && hold.note && <span data-private>{` · ${hold.note}`}</span>}
                    {hold.created_by && ` · by ${hold.created_by}`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {hold.active ? <Badge tone="warning">Reserved now</Badge> : <Badge>Upcoming</Badge>}
                  <Button size="sm" variant="ghost" onClick={() => remove(hold.id, hold.seat.label)} disabled={removing === hold.id}>
                    {removing === hold.id ? <DotLoader label="Removing" /> : "Remove"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
