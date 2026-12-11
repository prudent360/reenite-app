"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Search, UserPlus, UserRound } from "lucide-react";
import { findVisitorHosts, signInVisitor, signInWalkInVisitor, signOutVisitor, type VisitorHost } from "@/lib/actions/visitors";
import type { FormState, Visitor } from "@/lib/types";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form";
import { DotLoader } from "@/components/ui/loader";
import { Private } from "@/components/ui/private";
import { visitorStatus } from "@/components/visitors/visitor-manager";

const timeFormat = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });

/** The day's guests with sign in / sign out, a filter (name, code, phone or host), and walk-ins. */
export function VisitorDesk({ visitors, isToday }: { visitors: Visitor[]; isToday: boolean }) {
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [, startTransition] = useTransition();

  const term = filter.trim().toLowerCase();
  const shown = term
    ? visitors.filter((visitor) => [visitor.name, visitor.code, visitor.phone ?? "", visitor.host?.name ?? ""].some((value) => value.toLowerCase().includes(term)))
    : visitors;

  function run(id: number, action: () => Promise<FormState>) {
    setBusy(id);
    startTransition(async () => {
      const result = await action();
      setBusy(null);
      if (result.ok) {
        toast.success(result.message);
        setFilter("");
      } else toast.error(result.message ?? "That didn't work.");
    });
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <Card>
        <div className="border-b border-border p-4 sm:px-6">
          <label className="relative block">
            <span className="sr-only">Find a visitor</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Visitor code, name, phone or host"
              className="h-11 w-full rounded-xl border border-border bg-surface pl-10 pr-3.5 text-[15px] text-foreground placeholder:text-navy-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15"
            />
          </label>
        </div>
        {shown.length === 0 ? (
          <EmptyState icon={UserRound} title={visitors.length === 0 ? "No visitors expected" : "No one matches"} description={visitors.length === 0 ? "Members add guests from their dashboard. Walk-ins can be signed in on the right." : "Check the code or spelling."} />
        ) : (
          <ul className="divide-y divide-border">
            {shown.map((visitor) => (
              <li key={visitor.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
                    <Private>{visitor.name}</Private>
                    <span className="font-mono text-xs font-semibold tracking-widest text-muted">{visitor.code}</span>
                    <Badge tone={visitorStatus[visitor.status].tone}>{visitorStatus[visitor.status].label}</Badge>
                    {visitor.walk_in && <Badge>Walk-in</Badge>}
                  </p>
                  <p className="text-sm text-muted">
                    Visiting <Private>{visitor.host?.name}</Private>
                    {visitor.host?.phone ? (
                      <>
                        {" "}· <Private>{visitor.host.phone}</Private>
                      </>
                    ) : null}
                    {visitor.purpose ? ` · ${visitor.purpose}` : ""}
                  </p>
                  {visitor.arrived_at && (
                    <p className="text-xs text-muted">
                      In {timeFormat.format(new Date(visitor.arrived_at))}
                      {visitor.signed_in_by ? ` by ${visitor.signed_in_by}` : ""}
                      {visitor.left_at ? ` · Out ${timeFormat.format(new Date(visitor.left_at))}` : ""}
                    </p>
                  )}
                </div>
                <div className="shrink-0">
                  {visitor.status === "expected" && isToday && (
                    <Button size="sm" onClick={() => run(visitor.id, () => signInVisitor(visitor.id))} disabled={busy === visitor.id}>
                      {busy === visitor.id ? <DotLoader className="text-current" label="Signing in" /> : "Sign in"}
                    </Button>
                  )}
                  {visitor.status === "here" && (
                    <Button size="sm" variant="outline" onClick={() => run(visitor.id, () => signOutVisitor(visitor.id))} disabled={busy === visitor.id}>
                      {busy === visitor.id ? <DotLoader label="Signing out" /> : "Sign out"}
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {isToday && <WalkIn />}
    </div>
  );
}

/** Someone turned up without being on the list: find the member they're visiting and sign them in. */
function WalkIn() {
  const [search, setSearch] = useState("");
  const [results, setResults] = useState<VisitorHost[] | null>(null);
  const [host, setHost] = useState<VisitorHost | null>(null);
  const [form, setForm] = useState({ name: "", phone: "", purpose: "" });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, startSaving] = useTransition();

  useEffect(() => {
    const term = search.trim();
    if (host || term.length < 2) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      const found = await findVisitorHosts(term);
      if (!cancelled) setResults(found);
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [search, host]);

  const set = (field: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => setForm((current) => ({ ...current, [field]: event.target.value }));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!host) {
      setErrors({ host_id: ["Choose the member they're visiting."] });
      return;
    }
    startSaving(async () => {
      const result = await signInWalkInVisitor({ host_id: host.id, ...form });
      if (result.ok) {
        toast.success(result.message);
        setForm({ name: "", phone: "", purpose: "" });
        setHost(null);
        setSearch("");
        setResults(null);
        setErrors({});
      } else {
        setErrors(result.errors ?? {});
        if (!result.errors) toast.error(result.message ?? "That didn't work.");
      }
    });
  }

  return (
    <Card className="lg:sticky lg:top-24">
      <CardHeader title="Walk-in visitor" description="Not on the list? Sign them in for the member they're visiting." />
      <form onSubmit={submit} noValidate className="space-y-4 px-5 pb-6 sm:px-6">
        {host ? (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-surface-muted px-3.5 py-2.5 text-sm">
            <span className="min-w-0">
              <span className="block font-semibold text-foreground">
                <Private>{host.name}</Private>
              </span>
              <span className="block truncate text-muted">
                <Private>{host.phone ?? host.email}</Private>
              </span>
            </span>
            <button type="button" onClick={() => setHost(null)} className="text-sm font-semibold text-brand-600 hover:underline">
              Change
            </button>
          </div>
        ) : (
          <div>
            <TextField
              label="Visiting (member)"
              name="host"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                if (event.target.value.trim().length < 2) setResults(null);
              }}
              error={errors.host_id}
              placeholder="Name, email or phone"
              autoComplete="off"
            />
            {results && (
              <ul className="mt-2 divide-y divide-border overflow-hidden rounded-xl border border-border">
                {results.length === 0 && <li className="px-3.5 py-2.5 text-sm text-muted">No members match.</li>}
                {results.map((member) => (
                  <li key={member.id}>
                    <button type="button" onClick={() => setHost(member)} className="block w-full px-3.5 py-2.5 text-left text-sm hover:bg-surface-muted">
                      <span className="block font-semibold text-foreground">
                        <Private>{member.name}</Private>
                      </span>
                      <span className="block truncate text-muted">
                        <Private>{member.phone ?? member.email}</Private>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <TextField label="Visitor's name" name="name" value={form.name} onChange={set("name")} error={errors.name} autoComplete="off" />
        <TextField label="Visitor's phone (optional)" name="phone" type="tel" value={form.phone} onChange={set("phone")} error={errors.phone} />
        <TextField label="Reason (optional)" name="purpose" value={form.purpose} onChange={set("purpose")} error={errors.purpose} />
        <Button type="submit" className="w-full" disabled={saving}>
          {saving ? <DotLoader className="text-current" /> : (
            <>
              <UserPlus className="size-4" /> Sign in visitor
            </>
          )}
        </Button>
      </form>
    </Card>
  );
}
