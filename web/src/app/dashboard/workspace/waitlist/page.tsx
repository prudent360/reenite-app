import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BellRing } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { WaitlistList } from "@/components/booking/waitlist-list";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireCustomer } from "@/lib/session";
import type { WaitlistEntry } from "@/lib/types";

export const metadata: Metadata = { title: "Waitlist" };

export default function WaitlistPage() {
  return (
    <>
      <PageHeader title="Waitlist" description="Times you're waiting for. If one frees up, we'll email you, and the first to book gets it." />
      <Suspense fallback={<Skeleton className="h-64 max-w-3xl rounded-2xl" />}>
        <Waitlist />
      </Suspense>
    </>
  );
}

async function Waitlist() {
  await requireCustomer();
  const { data } = await api<{ data: WaitlistEntry[] }>("/waitlist");

  if (data.length === 0) {
    return (
      <Card className="max-w-3xl p-8 text-center">
        <BellRing className="mx-auto size-8 text-muted" />
        <p className="mt-3 font-semibold text-foreground">You&apos;re not waiting for anything</p>
        <p className="mt-1 text-sm text-muted">
          When a time you want is taken,{" "}
          <Link href="/dashboard/workspace/book" className="font-semibold text-brand-600 hover:underline">
            choose it while booking
          </Link>{" "}
          and join the waitlist.
        </p>
      </Card>
    );
  }

  return <WaitlistList entries={data} />;
}
