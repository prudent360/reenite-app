import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { VisitorDesk } from "@/components/admin/visitors/visitor-desk";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { can, requireStaff } from "@/lib/session";
import type { Visitor } from "@/lib/types";

export const metadata: Metadata = { title: "Visitors" };

/** Adds days to a YYYY-MM-DD date. */
function shiftDate(date: string, days: number): string {
  const value = new Date(`${date}T12:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

const dayFormat = new Intl.DateTimeFormat("en-NG", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

export default function AdminVisitorsPage({ searchParams }: PageProps<"/admin/visitors">) {
  return (
    <>
      <PageHeader title="Visitors" description="Guests members are expecting. Sign them in when they arrive and their host is told straight away." />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        {searchParams.then((query) => (
          <Desk date={typeof query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.date) ? query.date : null} />
        ))}
      </Suspense>
    </>
  );
}

async function Desk({ date }: { date: string | null }) {
  const staff = await requireStaff();
  if (!can(staff, "bookings.manage") && !can(staff, "bookings.checkin")) redirect("/admin?denied=1");
  const { data, date: shown } = await api<{ data: Visitor[]; date: string }>(`/admin/visitors${date ? `?date=${date}` : ""}`);
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/admin/visitors?date=${shiftDate(shown, -1)}`} className="grid size-9 place-items-center rounded-full border border-border text-foreground hover:bg-surface-muted" aria-label="Previous day">
          <ChevronLeft className="size-4" />
        </Link>
        <Link href={`/admin/visitors?date=${shiftDate(shown, 1)}`} className="grid size-9 place-items-center rounded-full border border-border text-foreground hover:bg-surface-muted" aria-label="Next day">
          <ChevronRight className="size-4" />
        </Link>
        <p className="font-semibold text-foreground">{shown === today ? "Today" : dayFormat.format(new Date(`${shown}T00:00:00Z`))}</p>
        {shown !== today && (
          <Link href="/admin/visitors" className="text-sm font-semibold text-brand-600 hover:underline">
            Back to today
          </Link>
        )}
      </div>
      <VisitorDesk visitors={data} isToday={shown === today} />
    </div>
  );
}
