"use client";

import { useState, useTransition } from "react";
import { Gift } from "lucide-react";
import { toast } from "sonner";
import { saveReferralSettings } from "@/lib/actions/growth";
import type { ReferralSettings } from "@/lib/types";
import { Badge, Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { SwitchField, TextField } from "@/components/ui/form";
import { formatNaira } from "@/lib/utils";

/** Refer-a-friend amounts (entered in naira, stored in kobo) and how the programme is doing. */
export function ReferralSettingsForm({ settings }: { settings: ReferralSettings }) {
  const [form, setForm] = useState({
    enabled: settings.enabled,
    friend: String(settings.friend_amount / 100),
    referrer: String(settings.referrer_amount / 100),
    minSpend: String(settings.min_spend / 100),
    days: String(settings.expires_days),
  });
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, startSaving] = useTransition();
  const naira = (value: string) => Math.round(Number(value || 0) * 100);

  function save() {
    startSaving(async () => {
      const result = await saveReferralSettings({
        enabled: form.enabled,
        friend_amount: naira(form.friend),
        referrer_amount: naira(form.referrer),
        min_spend: naira(form.minSpend),
        expires_days: Number(form.days || 0),
      });
      setErrors(result.errors ?? {});
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "Please check the highlighted fields.");
    });
  }

  const stats = settings.stats;

  return (
    <div className="max-w-4xl space-y-6">
      <div className="grid gap-4 sm:grid-cols-4">
        {[
          ["Friends referred", String(stats.referred)],
          ["Referrers rewarded", String(stats.rewarded)],
          ["Codes used", String(stats.codes_used)],
          ["Discount given", formatNaira(stats.discount_given)],
        ].map(([label, value]) => (
          <Card key={label} className="p-4">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{value}</p>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader
          title={<span className="inline-flex items-center gap-2"><Gift className="size-5 text-brand-500" /> Refer a friend</span>}
          description="Each customer gets a link to share. Discounts are personal single-use codes that work at any checkout."
          action={settings.enabled ? <Badge tone="success">Running</Badge> : <Badge>Off</Badge>}
        />
        <div className="space-y-5 p-5 sm:p-6">
          <div className="rounded-xl border border-border p-4">
            <SwitchField label="Run the referral programme" description="Turning it off stops new codes. Codes already sent keep working until they expire." checked={form.enabled} onChange={(event) => setForm({ ...form, enabled: event.target.checked })} />
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField label="Friend gets (₦)" name="friend" inputMode="decimal" value={form.friend} onChange={(event) => setForm({ ...form, friend: event.target.value })} error={errors.friend_amount} hint="Off their first purchase, when they sign up with a link." />
            <TextField label="Referrer gets (₦)" name="referrer" inputMode="decimal" value={form.referrer} onChange={(event) => setForm({ ...form, referrer: event.target.value })} error={errors.referrer_amount} hint="Off their next purchase, once the friend first pays." />
            <TextField label="Minimum spend (₦)" name="min_spend" inputMode="decimal" value={form.minSpend} onChange={(event) => setForm({ ...form, minSpend: event.target.value })} error={errors.min_spend} hint="For both codes. 0 for no minimum." />
            <TextField label="Codes expire after (days)" name="expires_days" inputMode="numeric" value={form.days} onChange={(event) => setForm({ ...form, days: event.target.value })} error={errors.expires_days} />
          </div>
        </div>
        <div className="flex justify-end border-t border-border p-5 sm:p-6">
          <Button onClick={save} disabled={saving}>
            {saving ? <DotLoader className="text-current" label="Saving" /> : "Save referral settings"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
