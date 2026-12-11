import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { VisitorManager } from "@/components/visitors/visitor-manager";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireCustomer } from "@/lib/session";
import type { Visitor } from "@/lib/types";

export const metadata: Metadata = { title: "Visitors" };

export default function VisitorsPage() {
  return (
    <>
      <PageHeader title="Visitors" description="Expecting someone? Add them here and send them their pass. Reception will sign them in and let you know they've arrived." />
      <Suspense fallback={<Skeleton className="h-96 max-w-3xl rounded-2xl" />}>
        <Visitors />
      </Suspense>
    </>
  );
}

async function Visitors() {
  await requireCustomer();
  const { data, locations } = await api<{ data: Visitor[]; locations: { id: number; name: string }[] }>("/visitors");

  return <VisitorManager visitors={data} locations={locations} />;
}
