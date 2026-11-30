import type { Metadata } from "next";
import { Suspense } from "react";
import { SystemHealthPanel } from "@/components/admin/settings/system-health-panel";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireStaff } from "@/lib/session";
import type { SystemHealth } from "@/lib/types";

export const metadata: Metadata = { title: "System health" };

export default function SystemHealthPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[520px] rounded-2xl" />}>
      <Health />
    </Suspense>
  );
}

async function Health() {
  await requireStaff("settings.manage");
  const { data } = await api<{ data: SystemHealth }>("/admin/settings/health");
  return <SystemHealthPanel health={data} />;
}
