import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, Mail, Phone } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { AnswersList } from "@/components/scholarships/answers-list";
import { ApplicationReview } from "@/components/scholarships/application-review";
import { Card, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { ApiError, api } from "@/lib/api";
import { requireStaff } from "@/lib/session";
import type { ScholarshipApplication } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Application" };

export default function ApplicationPage({ params }: PageProps<"/admin/scholarships/applications/[applicationId]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] rounded-2xl" />}>
      {params.then(({ applicationId }) => (
        <Application id={applicationId} />
      ))}
    </Suspense>
  );
}

async function Application({ id }: { id: string }) {
  await requireStaff("scholarships.manage");
  let application: ScholarshipApplication;
  try {
    ({ data: application } = await api<{ data: ScholarshipApplication }>(`/admin/scholarships/applications/${encodeURIComponent(id)}`));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const applicant = application.applicant;

  return (
    <>
      <Link href={`/admin/scholarships/${application.programme?.id}/applications`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground">
        <ArrowLeft className="size-4" /> {application.programme?.title}
      </Link>
      <PageHeader
        title={applicant?.name ?? "Application"}
        description={[application.reference, application.submitted_at ? `submitted ${formatDateTime(application.submitted_at)}` : "not submitted yet"].filter(Boolean).join(" · ")}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px] xl:items-start">
        <div className="space-y-6">
          {applicant && (
            <Card className="flex flex-wrap gap-x-6 gap-y-2 p-5 text-sm">
              <a href={`mailto:${applicant.email}`} className="inline-flex items-center gap-2 font-medium text-foreground hover:underline">
                <Mail className="size-4 text-brand-500" /> {applicant.email}
              </a>
              {applicant.phone && (
                <a href={`tel:${applicant.phone}`} className="inline-flex items-center gap-2 font-medium text-foreground hover:underline">
                  <Phone className="size-4 text-brand-500" /> {applicant.phone}
                </a>
              )}
              <Link href={`/admin/customers/${applicant.id}`} className="font-medium text-brand-600 hover:underline">
                Customer profile
              </Link>
            </Card>
          )}
          <Card>
            <CardHeader title="Answers" />
            <div className="p-5 sm:p-6">
              <AnswersList application={application} fileHref={(fileId) => `/files/admin/scholarships/${application.id}/${fileId}`} />
            </div>
          </Card>
        </div>
        <div className="xl:sticky xl:top-24">
          <ApplicationReview key={`${application.status}-${application.events?.length}`} application={application} />
        </div>
      </div>
    </>
  );
}
