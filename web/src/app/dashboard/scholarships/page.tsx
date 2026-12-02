import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, GraduationCap } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { deadlineText, PhaseBadge } from "@/components/scholarships/scholarship-bits";
import { Badge, Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { STATUS_STYLES } from "@/lib/scholarship-status";
import { getScholarships } from "@/lib/scholarships";
import { requireCustomer } from "@/lib/session";
import type { ScholarshipApplication } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Scholarships" };

export default function DashboardScholarshipsPage() {
  return (
    <>
      <PageHeader title="Scholarships" description="Your applications, and scholarships you can apply for." />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Scholarships />
      </Suspense>
    </>
  );
}

async function Scholarships() {
  await requireCustomer();
  const [{ data: applications }, programmes] = await Promise.all([api<{ data: ScholarshipApplication[] }>("/my-scholarships"), getScholarships()]);
  const appliedTo = new Set(applications.map((application) => application.programme?.slug));
  const open = programmes.filter((programme) => programme.is_open && !appliedTo.has(programme.slug));

  return (
    <div className="space-y-8">
      <Card>
        <CardHeader title="My applications" />
        {applications.length === 0 ? (
          <EmptyState icon={GraduationCap} title="No applications yet" description="When you start an application it appears here, with its status." className="py-10" />
        ) : (
          <ul className="divide-y divide-border">
            {applications.map((application) => {
              const style = STATUS_STYLES[application.status];
              return (
                <li key={application.id}>
                  <Link href={`/dashboard/scholarships/${application.programme?.slug}`} className="flex items-center gap-4 px-5 py-4 hover:bg-surface-muted/60">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-foreground">{application.programme?.title}</p>
                      <p className="text-sm text-muted">
                        {application.status === "draft"
                          ? application.programme?.is_open
                            ? `Not submitted yet${application.programme.closes_at ? ` · closes ${formatDateTime(application.programme.closes_at)}` : ""}`
                            : "Not submitted. Applications have closed."
                          : `${application.reference} · submitted ${formatDateTime(application.submitted_at)}`}
                      </p>
                    </div>
                    <Badge tone={style.tone}>{style.label}</Badge>
                    <ArrowRight className="size-4 text-muted" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {open.length > 0 && (
        <Card>
          <CardHeader title="Open for applications" />
          <ul className="divide-y divide-border">
            {open.map((programme) => (
              <li key={programme.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-foreground">{programme.title}</p>
                    <PhaseBadge phase={programme.phase} />
                  </div>
                  <p className="text-sm text-muted">{[programme.summary, deadlineText(programme)].filter(Boolean).join(" · ")}</p>
                </div>
                <div className="flex gap-2">
                  <Link href={`/scholarships/${programme.slug}`} className="text-sm font-semibold text-muted hover:text-foreground">
                    Details
                  </Link>
                  <Link href={`/dashboard/scholarships/${programme.slug}`} className="text-sm font-semibold text-brand-600 hover:underline">
                    Apply
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
