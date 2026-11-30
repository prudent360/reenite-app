import type { Metadata } from "next";
import { Suspense } from "react";
import { SmsSettingsForm } from "@/components/admin/settings/sms-settings-form";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireStaff } from "@/lib/session";
import type { SmsSettings } from "@/lib/types";

export const metadata: Metadata = { title: "SMS" };

export default function SmsSettingsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[560px] rounded-2xl" />}>
      <Sms />
    </Suspense>
  );
}

async function Sms() {
  await requireStaff("settings.manage");
  const { data } = await api<{ data: SmsSettings }>("/admin/settings/sms");
  return <SmsSettingsForm settings={data} />;
}
