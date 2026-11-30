import type { Metadata } from "next";
import { Suspense } from "react";
import { Gift } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ReferPanel } from "@/components/growth/refer-panel";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireCustomer } from "@/lib/session";
import type { ReferralPage } from "@/lib/types";

export const metadata: Metadata = { title: "Refer a friend" };

export default function ReferPage() {
  return (
    <>
      <PageHeader title="Refer a friend" description="Share your link. Your friend saves on their first purchase, and you earn a reward when they pay." />
      <Suspense fallback={<Skeleton className="h-96 max-w-4xl rounded-2xl" />}>
        <Refer />
      </Suspense>
    </>
  );
}

async function Refer() {
  await requireCustomer();
  const { data } = await api<{ data: ReferralPage }>("/referrals");

  if (!data.enabled) {
    return (
      <Card className="max-w-4xl p-8 text-center">
        <Gift className="mx-auto size-8 text-muted" />
        <p className="mt-3 font-semibold text-foreground">Referrals aren&apos;t running at the moment</p>
        <p className="mt-1 text-sm text-muted">Check back soon.</p>
      </Card>
    );
  }

  return <ReferPanel referral={data} />;
}
