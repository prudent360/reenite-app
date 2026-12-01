import type { Metadata } from "next";
import { Suspense } from "react";
import { AnnouncementsManager } from "@/components/admin/settings/announcements-manager";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireStaff } from "@/lib/session";
import type { Announcement } from "@/lib/types";

export const metadata: Metadata = { title: "Announcements" };

export default function AnnouncementsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] rounded-2xl" />}>
      <Announcements />
    </Suspense>
  );
}

async function Announcements() {
  await requireStaff("settings.manage");
  const { data } = await api<{ data: Announcement[] }>("/admin/settings/announcements");
  return <AnnouncementsManager announcements={data} />;
}
