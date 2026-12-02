import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ProgrammeTabs, submittedCount } from "@/components/scholarships/programme-tabs";
import { deadlineText, PhaseBadge } from "@/components/scholarships/scholarship-bits";
import type { ScholarshipProgramme } from "@/lib/types";

export function ProgrammeHeader({ programme, active }: { programme: ScholarshipProgramme; active: "details" | "form" | "applications" }) {
  return (
    <>
      <Link href="/admin/scholarships" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground">
        <ArrowLeft className="size-4" /> Scholarships
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {programme.title} <PhaseBadge phase={programme.phase} />
          </span>
        }
        description={deadlineText(programme) ?? "No deadline set yet."}
      />
      <ProgrammeTabs id={programme.id} active={active} submitted={submittedCount(programme.application_counts)} />
    </>
  );
}
