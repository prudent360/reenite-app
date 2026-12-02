import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Lock } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ApplicationForm } from "@/components/scholarships/application-form";
import { ApplicationStatus } from "@/components/scholarships/application-status";
import { deadlineText } from "@/components/scholarships/scholarship-bits";
import { Card, EmptyState } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { ApiError, api } from "@/lib/api";
import { requireCustomer } from "@/lib/session";
import type { ScholarshipApplication, ScholarshipProgramme } from "@/lib/types";

export const metadata: Metadata = { title: "Scholarship application" };

export default function ApplicationPage({ params }: PageProps<"/dashboard/scholarships/[slug]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] rounded-2xl" />}>
      {params.then(({ slug }) => (
        <Application slug={slug} />
      ))}
    </Suspense>
  );
}

async function Application({ slug }: { slug: string }) {
  const user = await requireCustomer();
  let programme: ScholarshipProgramme;
  let application: ScholarshipApplication | null;
  try {
    // Fresh, not cached: the deadline and the applicant's own answers must be current.
    [{ data: programme }, { data: application }] = await Promise.all([
      api<{ data: ScholarshipProgramme }>(`/scholarships/${encodeURIComponent(slug)}`),
      api<{ data: ScholarshipApplication | null }>(`/my-scholarships/${encodeURIComponent(slug)}`),
    ]);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }

  const submitted = application && application.status !== "draft";
  // Team members with view-only access can't apply on the owner's behalf.
  const readOnly = Boolean(user.team_access && user.team_access.role !== "manager");

  return (
    <>
      <Link href="/dashboard/scholarships" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground">
        <ArrowLeft className="size-4" /> Scholarships
      </Link>
      <PageHeader
        title={programme.title}
        description={submitted ? "Your application" : [deadlineText(programme), "Your answers save automatically as you go."].filter(Boolean).join(" · ")}
      />
      {submitted && application ? (
        <ApplicationStatus application={application} slug={slug} />
      ) : !programme.is_open ? (
        <Card>
          <EmptyState
            icon={Lock}
            title={programme.phase === "upcoming" ? "Applications haven't opened yet" : "Applications are closed"}
            description={
              programme.phase === "upcoming"
                ? `${deadlineText(programme)}. Come back then to apply.`
                : application
                  ? "The deadline passed before your application was submitted."
                  : "This intake has closed. Keep an eye on our scholarships page for the next one."
            }
          />
        </Card>
      ) : readOnly ? (
        <Card>
          <EmptyState icon={Lock} title="Only the account owner can apply" description="Ask them to sign in to fill in this application." />
        </Card>
      ) : (
        <ApplicationForm programme={programme} application={application} />
      )}
    </>
  );
}
