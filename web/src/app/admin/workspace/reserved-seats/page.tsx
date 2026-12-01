import type { Metadata } from "next";
import { Suspense } from "react";
import { Armchair } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { SeatHoldsManager } from "@/components/admin/workspace/seat-holds-manager";
import { Card, EmptyState } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireStaff } from "@/lib/session";
import type { SeatHoldsPage } from "@/lib/types";

export const metadata: Metadata = { title: "Reserved seats" };

export default function ReservedSeatsPage({ searchParams }: PageProps<"/admin/workspace/reserved-seats">) {
  return (
    <>
      <PageHeader title="Reserved seats" description="Keep a seat for a customer, such as a member's usual desk. Nobody else can book it while it's reserved; the customer still can." />
      <Suspense fallback={<Skeleton className="h-[600px] rounded-2xl" />}>
        {searchParams.then((query) => (
          <Holds space={typeof query.space === "string" ? query.space : ""} />
        ))}
      </Suspense>
    </>
  );
}

async function Holds({ space }: { space: string }) {
  await requireStaff("bookings.manage");
  const { data } = await api<{ data: SeatHoldsPage }>(`/admin/seat-holds${space ? `?space=${encodeURIComponent(space)}` : ""}`);

  if (data.spaces.length === 0) {
    return (
      <Card>
        <EmptyState icon={Armchair} title="No seats to reserve yet" description="Set up named seats on a shared space first (Workspace, Spaces, then Seats)." />
      </Card>
    );
  }

  return <SeatHoldsManager page={data} />;
}
