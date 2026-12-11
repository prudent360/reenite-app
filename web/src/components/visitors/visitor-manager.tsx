"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Copy, MessageCircle, UserPlus } from "lucide-react";
import { cancelVisitor, registerVisitor } from "@/lib/actions/visitors";
import type { Visitor, VisitorStatus } from "@/lib/types";
import { Badge, Card, CardHeader } from "@/components/ui/card";
import { Button, buttonClasses } from "@/components/ui/button";
import { SelectField, TextField } from "@/components/ui/form";
import { DotLoader } from "@/components/ui/loader";

/** Today's date in Lagos, as YYYY-MM-DD. */
const lagosToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

const dayFormat = new Intl.DateTimeFormat("en-NG", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const timeFormat = new Intl.DateTimeFormat("en-NG", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Africa/Lagos" });

export const visitorStatus: Record<VisitorStatus, { label: string; tone: "info" | "success" | "neutral" | "danger" | "warning" }> = {
  expected: { label: "Expected", tone: "info" },
  here: { label: "Here now", tone: "success" },
  left: { label: "Left", tone: "neutral" },
  missed: { label: "Didn't come", tone: "warning" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

function shareText(visitor: Visitor): string {
  return `Hi ${visitor.name.split(" ")[0]}, here's your visitor pass for ${dayFormat.format(new Date(`${visitor.visit_date}T00:00:00Z`))}. Show it at reception when you arrive: ${visitor.pass_url}`;
}

export function VisitorManager({ visitors, locations }: { visitors: Visitor[]; locations: { id: number; name: string }[] }) {
  const empty = { name: "", phone: "", purpose: "", visit_date: lagosToday(), location_id: (locations[0]?.id ?? null) as number | null };
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, startSaving] = useTransition();
  const [busy, setBusy] = useState<number | null>(null);
  const [, startCancelling] = useTransition();

  const set = (field: "name" | "phone" | "purpose" | "visit_date") => (event: React.ChangeEvent<HTMLInputElement>) => setForm((current) => ({ ...current, [field]: event.target.value }));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startSaving(async () => {
      const result = await registerVisitor(form);
      if (result.ok) {
        toast.success(result.message);
        setErrors({});
        setForm({ ...empty, visit_date: form.visit_date, location_id: form.location_id });
      } else {
        setErrors(result.errors ?? {});
        if (!result.errors) toast.error(result.message ?? "That didn't work.");
      }
    });
  }

  function cancel(visitor: Visitor) {
    if (!window.confirm(`Cancel ${visitor.name}'s visit? Their pass will stop working.`)) return;
    setBusy(visitor.id);
    startCancelling(async () => {
      const result = await cancelVisitor(visitor.id);
      setBusy(null);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "That didn't work.");
    });
  }

  async function copy(visitor: Visitor) {
    try {
      await navigator.clipboard.writeText(visitor.pass_url ?? "");
      toast.success("Pass link copied.");
    } catch {
      toast.error("Couldn't copy. Press and hold the link to copy it instead.");
    }
  }

  const upcoming = visitors.filter((visitor) => ["expected", "here"].includes(visitor.status));
  const past = visitors.filter((visitor) => !["expected", "here"].includes(visitor.status));

  return (
    <div className="grid max-w-5xl items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-6">
        <Card>
          <CardHeader title="Coming up" />
          {upcoming.length === 0 ? (
            <p className="px-5 pb-6 text-sm text-muted sm:px-6">Nobody yet. Add a visitor and we&apos;ll give you a pass to send them.</p>
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {upcoming.map((visitor) => (
                <li key={visitor.id} className="space-y-3 p-5 sm:px-6">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{visitor.name}</p>
                      <p className="text-sm text-muted">
                        {dayFormat.format(new Date(`${visitor.visit_date}T00:00:00Z`))}
                        {visitor.location && locations.length > 1 ? ` · ${visitor.location.name}` : ""}
                        {visitor.purpose ? ` · ${visitor.purpose}` : ""}
                      </p>
                      {visitor.arrived_at && <p className="text-sm text-success">Arrived at {timeFormat.format(new Date(visitor.arrived_at))}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold tracking-widest text-foreground">{visitor.code}</span>
                      <Badge tone={visitorStatus[visitor.status].tone}>{visitorStatus[visitor.status].label}</Badge>
                    </div>
                  </div>
                  {visitor.status === "expected" && (
                    <div className="flex flex-wrap gap-2">
                      <a
                        className={buttonClasses({ size: "sm" })}
                        href={`https://wa.me/${visitor.phone ? visitor.phone.replace(/\D/g, "").replace(/^0/, "234") : ""}?text=${encodeURIComponent(shareText(visitor))}`}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <MessageCircle className="size-4" /> Send on WhatsApp
                      </a>
                      <Button size="sm" variant="outline" onClick={() => copy(visitor)}>
                        <Copy className="size-4" /> Copy pass link
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => cancel(visitor)} disabled={busy === visitor.id}>
                        {busy === visitor.id ? <DotLoader label="Cancelling" /> : "Cancel visit"}
                      </Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {past.length > 0 && (
          <Card>
            <CardHeader title="Recent visitors" description="The last 30 days." />
            <ul className="divide-y divide-border border-t border-border">
              {past.map((visitor) => (
                <li key={visitor.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm sm:px-6">
                  <span className="min-w-0">
                    <span className="font-medium text-foreground">{visitor.name}</span>
                    <span className="text-muted"> · {dayFormat.format(new Date(`${visitor.visit_date}T00:00:00Z`))}</span>
                  </span>
                  <Badge tone={visitorStatus[visitor.status].tone}>{visitorStatus[visitor.status].label}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <Card className="lg:sticky lg:top-24">
        <CardHeader title="Add a visitor" />
        <form onSubmit={submit} noValidate className="space-y-4 px-5 pb-6 sm:px-6">
          <TextField label="Their name" name="name" value={form.name} onChange={set("name")} error={errors.name} autoComplete="off" />
          <TextField label="Phone (optional)" name="phone" type="tel" value={form.phone} onChange={set("phone")} error={errors.phone} hint="Lets you send the pass on WhatsApp in one tap." />
          <TextField label="Date" name="visit_date" type="date" min={lagosToday()} value={form.visit_date} onChange={set("visit_date")} error={errors.visit_date} />
          {locations.length > 1 && (
            <SelectField
              label="Location"
              name="location_id"
              value={String(form.location_id ?? "")}
              onChange={(event) => setForm((current) => ({ ...current, location_id: Number(event.target.value) || null }))}
              error={errors.location_id}
            >
              {locations.map((location) => (
                <option key={location.id} value={location.id}>
                  {location.name}
                </option>
              ))}
            </SelectField>
          )}
          <TextField label="Reason (optional)" name="purpose" value={form.purpose} onChange={set("purpose")} error={errors.purpose} placeholder="e.g. Client meeting" />
          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? <DotLoader className="text-current" /> : (
              <>
                <UserPlus className="size-4" /> Add visitor
              </>
            )}
          </Button>
        </form>
      </Card>
    </div>
  );
}
