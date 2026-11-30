"use client";

import { useState, useTransition } from "react";
import { CircleCheck } from "lucide-react";
import { acceptTeamInvitation, openSharedAccount } from "@/lib/actions/team";
import { Alert } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";

export function AcceptInvitation({ token, ownerName }: { token: string; ownerName: string }) {
  const [accepted, setAccepted] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function accept() {
    startTransition(async () => {
      const result = await acceptTeamInvitation(token);
      if (result.ok) {
        const shared = result.data?.find((account) => account.owner_name === ownerName);
        setAccepted(shared?.id ?? 0);
      } else {
        setError(result.message ?? "Couldn't accept the invitation.");
      }
    });
  }

  function open() {
    if (!accepted) return;
    startTransition(async () => {
      const result = await openSharedAccount(accepted);
      if (result.ok && result.href) window.location.assign(result.href);
      else setError(result.message ?? "Couldn't open the account.");
    });
  }

  if (accepted !== null) {
    return (
      <div className="space-y-4">
        <Alert tone="success" icon={CircleCheck}>
          You can now use {ownerName}&apos;s account. Open it any time from Team in your dashboard.
        </Alert>
        <Button onClick={open} disabled={pending || !accepted} className="w-full">
          {pending ? <DotLoader className="text-current" label="Opening" /> : `Open ${ownerName}'s account`}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Button onClick={accept} disabled={pending} className="w-full" size="lg">
        {pending ? <DotLoader className="text-current" label="Accepting" /> : "Accept invitation"}
      </Button>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
