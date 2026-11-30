import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Users } from "lucide-react";
import { AcceptInvitation } from "@/components/team/accept-invitation";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { ApiError, api } from "@/lib/api";
import { getOptionalUser } from "@/lib/session";
import type { TeamInvitation } from "@/lib/types";

export const metadata: Metadata = { title: "Team invitation", robots: { index: false } };

/** Opened from the invitation email. */
export default function TeamInvitePage({ params }: PageProps<"/team-invite/[token]">) {
  return (
    <section className="mx-auto max-w-lg px-4 py-10 sm:px-6 sm:py-16">
      <Suspense fallback={<Skeleton className="h-80 rounded-3xl" />}>
        {params.then(({ token }) => (
          <Invitation token={token} />
        ))}
      </Suspense>
    </section>
  );
}

async function Invitation({ token }: { token: string }) {
  let invitation: TeamInvitation;
  try {
    ({ data: invitation } = await api<{ data: TeamInvitation }>(`/team-invitations/${encodeURIComponent(token)}`, { anonymous: true }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <Card className="p-8 text-center">
          <h1 className="text-xl font-bold text-foreground">This invitation has expired</h1>
          <p className="mt-2 text-sm text-muted">It was cancelled, already used, or is more than a week old. Ask the person who invited you to send a new one.</p>
        </Card>
      );
    }
    throw error;
  }

  const user = await getOptionalUser();
  const here = `/team-invite/${token}`;

  return (
    <Card className="p-8">
      <span className="mb-4 grid size-12 place-items-center rounded-full bg-brand-500/10 text-brand-600">
        <Users className="size-6" />
      </span>
      <h1 className="text-2xl font-extrabold text-foreground">Join {invitation.owner_name}&apos;s account</h1>
      <p className="mt-2 text-muted">
        {invitation.owner_name} invited <strong className="text-foreground">{invitation.email}</strong> to use their Reenite account as a {invitation.role_label.toLowerCase()}.{" "}
        {invitation.role === "manager" ? "You'll be able to book, order, pay and message the team for them." : "You'll be able to see their orders, bookings, documents and invoices."}
      </p>

      <div className="mt-6">
        {!user ? (
          <div className="flex flex-col gap-2 sm:flex-row">
            {invitation.has_account ? (
              <Link href={`/login?${new URLSearchParams({ next: here })}`} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-brand-500 px-5 font-semibold text-white hover:bg-brand-600">
                Sign in to accept
              </Link>
            ) : (
              <Link href={`/register?${new URLSearchParams({ email: invitation.email, next: here })}`} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-brand-500 px-5 font-semibold text-white hover:bg-brand-600">
                Create an account to accept
              </Link>
            )}
          </div>
        ) : user.email.toLowerCase() !== invitation.email ? (
          <p className="rounded-xl bg-warning-soft px-4 py-3 text-sm text-warning">
            You&apos;re signed in as {user.email}. Sign out and sign in with {invitation.email} to accept this invitation.
          </p>
        ) : (
          <AcceptInvitation token={token} ownerName={invitation.owner_name} />
        )}
      </div>
    </Card>
  );
}
