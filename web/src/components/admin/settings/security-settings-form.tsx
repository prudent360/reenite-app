"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { toast } from "sonner";
import { resetStaffTwoFactor, saveSecuritySettings } from "@/lib/actions/settings";
import type { SecuritySettings } from "@/lib/types";
import { Alert, Badge, Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { SwitchField } from "@/components/ui/form";
import { formatDate } from "@/lib/utils";

/** Require two-step sign-in for staff, see who has it on, and reset it for someone who lost their phone. */
export function SecuritySettingsForm({ settings, currentUserId, ownTwoFactor }: { settings: SecuritySettings; currentUserId: number; ownTwoFactor: boolean }) {
  const [required, setRequired] = useState(settings.require_staff_two_factor);
  const [busy, setBusy] = useState<number | "save" | null>(null);
  const [, startTransition] = useTransition();
  const withoutIt = settings.staff.filter((member) => !member.two_factor_enabled && member.status === "active").length;

  function toggle(on: boolean) {
    setBusy("save");
    startTransition(async () => {
      const result = await saveSecuritySettings(on);
      setBusy(null);
      if (result.ok) {
        setRequired(on);
        toast.success(result.message);
      } else {
        toast.error(result.message ?? "Couldn't save.");
      }
    });
  }

  function reset(id: number, name: string) {
    if (!window.confirm(`Reset two-step sign-in for ${name}? They'll be signed out everywhere${required ? " and asked to set it up again when they next sign in" : ""}. Only do this if you've confirmed it's really them.`)) return;
    setBusy(id);
    startTransition(async () => {
      const result = await resetStaffTwoFactor(id);
      setBusy(null);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "Couldn't reset it.");
    });
  }

  return (
    <div className="max-w-4xl space-y-6">
      <Card>
        <CardHeader title={<span className="inline-flex items-center gap-2"><ShieldCheck className="size-5 text-brand-500" /> Two-step sign-in for staff</span>} description="Staff type a code from an authenticator app after their password. Strongly recommended, because staff can see customer details and change payment settings." />
        <div className="space-y-4 p-5 sm:p-6">
          {!ownTwoFactor && (
            <Alert tone="warning" icon={ShieldOff} title="Set it up on your own account first">
              So you can&apos;t lock yourself out.{" "}
              <Link href="/admin/profile" className="font-semibold underline">
                Go to your profile
              </Link>
            </Alert>
          )}
          <div className="rounded-xl border border-border p-4">
            <SwitchField
              label="Require two-step sign-in for all staff"
              description={required ? `Staff without it are asked to set it up before they can use the admin area. ${withoutIt} active staff ${withoutIt === 1 ? "hasn't" : "haven't"} yet.` : "Staff can choose to switch it on from their profile."}
              checked={required}
              disabled={busy === "save" || (!required && !ownTwoFactor)}
              onChange={(event) => toggle(event.target.checked)}
            />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader title="Staff" description="Reset someone's two-step sign-in if they've lost their phone and their recovery codes." />
        <ul className="divide-y divide-border">
          {settings.staff.map((member) => (
            <li key={member.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">
                  {member.name} {member.id === currentUserId && <span className="text-sm font-normal text-muted">(you)</span>}
                </p>
                <p className="truncate text-sm text-muted">{member.email}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {member.status !== "active" && <Badge>Suspended</Badge>}
                {member.two_factor_enabled ? <Badge tone="success">On since {formatDate(member.two_factor_since)}</Badge> : <Badge tone={required ? "warning" : undefined}>Off</Badge>}
                {member.two_factor_enabled && member.id !== currentUserId && (
                  <Button size="sm" variant="ghost" disabled={busy === member.id} onClick={() => reset(member.id, member.name)}>
                    {busy === member.id ? <DotLoader label="Resetting" /> : "Reset"}
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
