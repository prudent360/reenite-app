import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, GraduationCap, Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { deadlineText, PhaseBadge } from "@/components/scholarships/scholarship-bits";
import { submittedCount } from "@/components/scholarships/programme-tabs";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireStaff } from "@/lib/session";
import type { ScholarshipProgramme } from "@/lib/types";

export const metadata: Metadata = { title: "Scholarships" };

export default function AdminScholarshipsPage() {
  return (
    <>
      <PageHeader
        title="Scholarships"
        description="Set up programmes and their application forms, then review applications."
        actions={
          <ButtonLink href="/admin/scholarships/new">
            <Plus className="size-4" /> New scholarship
          </ButtonLink>
        }
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Programmes />
      </Suspense>
    </>
  );
}

async function Programmes() {
  await requireStaff("scholarships.manage");
  const { data: programmes } = await api<{ data: ScholarshipProgramme[] }>("/admin/scholarships");

  if (programmes.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={GraduationCap}
          title="No scholarships yet"
          description="Create one, build its application form, then publish it to start taking applications on reenite.com/scholarships."
          action={<ButtonLink href="/admin/scholarships/new">New scholarship</ButtonLink>}
        />
      </Card>
    );
  }

  return (
    <Card>
      <ul className="divide-y divide-border">
        {programmes.map((programme) => {
          const counts = programme.application_counts;
          const submitted = submittedCount(counts);
          return (
            <li key={programme.id}>
              <Link href={`/admin/scholarships/${programme.id}/applications`} className="flex flex-col gap-3 px-5 py-4 hover:bg-surface-muted/60 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-foreground">{programme.title}</p>
                    <PhaseBadge phase={programme.phase} />
                  </div>
                  <p className="text-sm text-muted">{deadlineText(programme) ?? "No deadline set"}</p>
                </div>
                <dl className="flex gap-6 text-sm">
                  <div>
                    <dt className="text-xs text-muted">Submitted</dt>
                    <dd className="font-semibold text-foreground">{submitted}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Shortlisted</dt>
                    <dd className="font-semibold text-foreground">{counts?.shortlisted ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Accepted</dt>
                    <dd className="font-semibold text-foreground">{counts?.accepted ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-muted">Drafts</dt>
                    <dd className="font-semibold text-foreground">{counts?.draft ?? 0}</dd>
                  </div>
                </dl>
                <ArrowRight className="hidden size-4 text-muted sm:block" />
              </Link>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
