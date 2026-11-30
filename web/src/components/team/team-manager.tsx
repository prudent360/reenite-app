"use client";

import { useState, useTransition } from "react";
import { ArrowRight, LogOut, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { changeTeamRole, inviteTeamMember, leaveSharedAccount, openSharedAccount, removeTeamMember } from "@/lib/actions/team";
import type { SharedAccount, TeamMember } from "@/lib/types";
import { Badge, Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { SelectField, TextField } from "@/components/ui/form";
import { formatDate } from "@/lib/utils";

const ROLE_HELP = {
  manager: "Can book, order, pay and message the team for you. Can't change your password, saved cards, signatures or team.",
  viewer: "Can see your orders, bookings, documents and invoices, but not change anything.",
};

/** The owner's side: invite people, change what they can do, and remove them. */
export function TeamManager({ members }: { members: TeamMember[] }) {
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"manager" | "viewer">("viewer");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState<number | "invite" | null>(null);
  const [, startTransition] = useTransition();

  function invite(event: React.FormEvent) {
    event.preventDefault();
    setBusy("invite");
    startTransition(async () => {
      const result = await inviteTeamMember(email.trim().toLowerCase(), role);
      setBusy(null);
      setErrors(result.errors ?? {});
      if (result.ok) {
        setEmail("");
        toast.success(result.message);
      } else if (result.message) {
        toast.error(result.message);
      }
    });
  }

  function act(id: number, call: () => ReturnType<typeof removeTeamMember>) {
    setBusy(id);
    startTransition(async () => {
      const result = await call();
      setBusy(null);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "That didn't work.");
    });
  }

  return (
    <Card>
      <CardHeader title={<span className="inline-flex items-center gap-2"><Users className="size-5 text-brand-500" /> Your team</span>} description="People you invite sign in with their own email and password, and you can remove them at any time." />
      <form onSubmit={invite} className="grid gap-3 border-b border-border p-5 sm:grid-cols-[1fr_180px_auto] sm:items-start sm:p-6">
        <TextField label="Email address" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} error={errors.email} placeholder="accountant@example.com" />
        <SelectField label="Can" name="role" value={role} onChange={(event) => setRole(event.target.value as "manager" | "viewer")}>
          <option value="viewer">View only</option>
          <option value="manager">Manage</option>
        </SelectField>
        <Button type="submit" className="sm:mt-7" disabled={busy === "invite" || !email.trim()}>
          {busy === "invite" ? <DotLoader className="text-current" label="Sending" /> : <><UserPlus className="size-4" /> Invite</>}
        </Button>
        <p className="text-[13px] text-muted sm:col-span-3">{ROLE_HELP[role]}</p>
      </form>

      {members.length === 0 ? (
        <p className="p-5 text-sm text-muted sm:p-6">Nobody else can use your account yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {members.map((member) => (
            <li key={member.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="min-w-0">
                <p className="truncate font-semibold text-foreground">{member.name ?? member.email}</p>
                <p className="truncate text-sm text-muted">
                  {member.name && `${member.email} · `}
                  {member.status === "active"
                    ? member.last_opened_at ? `Last used ${formatDate(member.last_opened_at)}` : "Hasn't used your account yet"
                    : `Invited ${formatDate(member.invited_at)}`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {member.status === "invited" && <Badge tone="warning">Invited</Badge>}
                {member.status === "expired" && <Badge tone="danger">Invite expired</Badge>}
                <select
                  aria-label={`What ${member.email} can do`}
                  value={member.role}
                  disabled={busy === member.id}
                  onChange={(event) => act(member.id, () => changeTeamRole(member.id, event.target.value))}
                  className="h-9 rounded-lg border border-border bg-surface px-2 text-sm text-foreground"
                >
                  <option value="viewer">View only</option>
                  <option value="manager">Manage</option>
                </select>
                {member.status === "expired" && (
                  <Button size="sm" variant="outline" disabled={busy === member.id} onClick={() => act(member.id, () => inviteTeamMember(member.email, member.role))}>
                    Resend
                  </Button>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Remove ${member.email}`}
                  disabled={busy === member.id}
                  onClick={() => {
                    if (window.confirm(`Remove ${member.email}? They lose access straight away.`)) act(member.id, () => removeTeamMember(member.id));
                  }}
                >
                  {busy === member.id ? <DotLoader label="Working" /> : <Trash2 className="size-4 text-danger" />}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** The member's side: accounts others have shared, to open or leave. */
export function SharedAccounts({ accounts }: { accounts: SharedAccount[] }) {
  const [busy, setBusy] = useState<number | null>(null);
  const [, startTransition] = useTransition();

  if (accounts.length === 0) return null;

  function open(id: number) {
    setBusy(id);
    startTransition(async () => {
      const result = await openSharedAccount(id);
      if (result.ok && result.href) {
        // A full page load, so none of your own pages stay cached while you use theirs.
        window.location.assign(result.href);
      } else {
        setBusy(null);
        toast.error(result.message ?? "Couldn't open that account.");
      }
    });
  }

  function leave(account: SharedAccount) {
    if (!window.confirm(`Stop using ${account.owner_name}'s account? They'd need to invite you again.`)) return;
    setBusy(account.id);
    startTransition(async () => {
      const result = await leaveSharedAccount(account.id);
      setBusy(null);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "That didn't work.");
    });
  }

  return (
    <Card>
      <CardHeader title="Shared with you" description="Accounts you can use. Anything you do there is done for the account owner." />
      <ul className="divide-y divide-border">
        {accounts.map((account) => (
          <li key={account.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="min-w-0">
              <p className="truncate font-semibold text-foreground">{account.owner_name}</p>
              <p className="truncate text-sm text-muted">{account.owner_email} · {account.role === "manager" ? "You can manage" : "You can view"}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button size="sm" onClick={() => open(account.id)} disabled={busy === account.id}>
                {busy === account.id ? <DotLoader className="text-current" label="Opening" /> : <>Open <ArrowRight className="size-4" /></>}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => leave(account)} disabled={busy === account.id}>
                <LogOut className="size-4" /> Leave
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
