import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarDays, MapPin, UserRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { ApiError, api } from "@/lib/api";
import type { VisitorPass } from "@/lib/types";

export const metadata: Metadata = { title: "Visitor pass", robots: { index: false } };

const dateFormat = new Intl.DateTimeFormat("en-NG", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** The pass a member shared with their guest: the code to show at reception. */
export default function VisitorPassRoute({ params }: PageProps<"/visit/[token]">) {
  return (
    <section className="mx-auto max-w-md px-4 py-10 sm:px-6 sm:py-16">
      <Suspense fallback={<Skeleton className="h-[420px] rounded-3xl" />}>
        {params.then(({ token }) => (
          <Pass token={token} />
        ))}
      </Suspense>
    </section>
  );
}

async function Pass({ token }: { token: string }) {
  let pass: VisitorPass;
  try {
    ({ data: pass } = await api<{ data: VisitorPass }>(`/visit/${encodeURIComponent(token)}`, { anonymous: true }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return (
        <Card className="p-8 text-center">
          <h1 className="text-xl font-bold text-foreground">This visitor pass isn&apos;t valid</h1>
          <p className="mt-2 text-sm text-muted">Please ask the person you&apos;re visiting to send it again, or give their name at reception.</p>
        </Card>
      );
    }
    throw error;
  }

  const note = {
    expected: "Show this code at reception and we'll let your host know you're here.",
    here: "You're signed in. Welcome!",
    left: "You've been signed out. Thanks for visiting.",
    missed: "This pass was for a day that has passed. Ask your host for a new one.",
    cancelled: "Your host cancelled this visit. Please check with them.",
  }[pass.status];

  return (
    <article className="overflow-hidden rounded-3xl border border-border bg-surface">
      <header className="bg-navy-900 px-6 py-5 text-white">
        <p className="text-sm font-semibold text-white/70">Visitor pass</p>
        <h1 className="mt-1 text-2xl font-bold">{pass.name}</h1>
      </header>
      <div className="space-y-3 p-6 text-[15px]">
        <p className="flex items-start gap-2.5 text-foreground">
          <UserRound className="mt-0.5 size-4 shrink-0 text-muted" /> Visiting {pass.host_name}
        </p>
        <p className="flex items-start gap-2.5 text-foreground">
          <CalendarDays className="mt-0.5 size-4 shrink-0 text-muted" /> {dateFormat.format(new Date(`${pass.visit_date}T00:00:00Z`))}
        </p>
        {pass.location && (
          <p className="flex items-start gap-2.5 text-foreground">
            <MapPin className="mt-0.5 size-4 shrink-0 text-muted" />
            <span>
              {pass.location.name}
              <span className="block text-sm text-muted">{pass.location.address}</span>
            </span>
          </p>
        )}
      </div>
      <div className="border-t border-dashed border-border bg-surface-muted/60 p-6 text-center">
        <p className="text-xs font-semibold text-muted">Visitor code</p>
        <p className={`font-mono text-4xl font-bold tracking-[0.2em] ${pass.status === "expected" ? "text-foreground" : "text-muted line-through"}`}>{pass.code}</p>
        <p className="mt-2 text-sm text-muted">{note}</p>
      </div>
    </article>
  );
}
