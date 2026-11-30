import type { Metadata } from "next";
import { Suspense } from "react";
import { Info } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { SharedAccounts, TeamManager } from "@/components/team/team-manager";
import { Alert } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireCustomer } from "@/lib/session";
import type { SharedAccount, TeamMember } from "@/lib/types";

export const metadata: Metadata = { title: "Team" };

export default function TeamPage() {
  return (
    <>
      <PageHeader title="Team" description="Let your accountant, co-founder or assistant use your account, and open accounts others have shared with you." />
      <Suspense fallback={<Skeleton className="h-96 max-w-4xl rounded-2xl" />}>
        <Team />
      </Suspense>
    </>
  );
}

async function Team() {
  const user = await requireCustomer();
  if (user.team_access || user.signed_in_by) {
    return (
      <Alert tone="info" icon={Info} title="Only the account owner can manage their team" className="max-w-4xl">
        {user.name} adds and removes people from their own account.
      </Alert>
    );
  }

  const [{ data: members }, { data: shared }] = await Promise.all([
    api<{ data: TeamMember[] }>("/team"),
    api<{ data: SharedAccount[] }>("/team/shared"),
  ]);

  return (
    <div className="max-w-4xl space-y-6">
      <TeamManager members={members} />
      <SharedAccounts accounts={shared} />
    </div>
  );
}
