import type { Metadata } from "next";
import { Suspense } from "react";
import { SecuritySettingsForm } from "@/components/admin/settings/security-settings-form";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireStaff } from "@/lib/session";
import type { SecuritySettings } from "@/lib/types";

export const metadata: Metadata = { title: "Security" };

export default function SecuritySettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] rounded-2xl" />}>
      <Security />
    </Suspense>
  );
}

async function Security() {
  const user = await requireStaff("settings.manage");
  const { data } = await api<{ data: SecuritySettings }>("/admin/settings/security");
  return <SecuritySettingsForm settings={data} currentUserId={user.id} ownTwoFactor={user.two_factor_enabled ?? false} />;
}
