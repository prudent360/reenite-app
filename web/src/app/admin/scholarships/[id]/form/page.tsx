import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckCircle2 } from "lucide-react";
import { submittedCount } from "@/components/scholarships/programme-tabs";
import { ScholarshipFormBuilder } from "@/components/scholarships/scholarship-form-builder";
import { Alert } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { ProgrammeHeader } from "../header";
import { loadProgramme } from "../load";

export const metadata: Metadata = { title: "Application form" };

export default function ScholarshipFormPage({ params, searchParams }: PageProps<"/admin/scholarships/[id]/form">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] rounded-2xl" />}>
      {Promise.all([params, searchParams]).then(([{ id }, query]) => (
        <Builder id={id} created={query.created === "1"} />
      ))}
    </Suspense>
  );
}

async function Builder({ id, created }: { id: string; created: boolean }) {
  const programme = await loadProgramme(id);
  return (
    <>
      <ProgrammeHeader programme={programme} active="form" />
      {created && (
        <Alert tone="success" icon={CheckCircle2} className="mb-6">
          Scholarship created. Now add the questions applicants answer. When you&apos;re ready, switch on Published under Details.
        </Alert>
      )}
      <div className="max-w-4xl">
        <ScholarshipFormBuilder programmeId={programme.id} initial={programme.form_fields ?? []} submittedCount={submittedCount(programme.application_counts)} />
      </div>
    </>
  );
}
