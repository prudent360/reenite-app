import type { Metadata } from "next";
import { Suspense } from "react";
import { ReferralSettingsForm } from "@/components/admin/settings/referral-settings-form";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireStaff } from "@/lib/session";
import type { ReferralSettings } from "@/lib/types";

export const metadata: Metadata = { title: "Referrals" };

export default function ReferralSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] rounded-2xl" />}>
      <Referrals />
    </Suspense>
  );
}

async function Referrals() {
  await requireStaff("settings.manage");
  const { data } = await api<{ data: ReferralSettings }>("/admin/settings/referrals");
  return <ReferralSettingsForm settings={data} />;
}
