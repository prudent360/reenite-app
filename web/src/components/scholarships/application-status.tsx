import { CheckCircle2, Clock } from "lucide-react";
import { AnswersList } from "@/components/scholarships/answers-list";
import { Badge, Card, CardHeader } from "@/components/ui/card";
import { STATUS_STYLES } from "@/lib/scholarship-status";
import type { ScholarshipApplication } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

/** A submitted application, as the applicant sees it: where it is, what we've told them, and their answers. */
export function ApplicationStatus({ application, slug }: { application: ScholarshipApplication; slug: string }) {
  const style = STATUS_STYLES[application.status];
  const updates = (application.events ?? []).filter((event) => event.type !== "note");

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div className="space-y-6">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-3">
            <Badge tone={style.tone} className="text-sm">
              {style.label}
            </Badge>
            {application.reference && <span className="font-mono text-sm text-muted">{application.reference}</span>}
          </div>
          <p className="mt-3 text-foreground">
            {application.status === "submitted"
              ? "Thanks for applying. We'll review every application after the deadline and email you with any news."
              : (updates[0]?.body ?? "We'll email you if anything changes.")}
          </p>
          {application.submitted_at && <p className="mt-2 text-sm text-muted">Submitted {formatDateTime(application.submitted_at)}</p>}
        </Card>

        <Card>
          <CardHeader title="Your answers" description="A copy of what you sent. Answers can't be changed after submitting." />
          <div className="p-5 sm:p-6">
            <AnswersList application={application} fileHref={(fileId) => `/files/scholarships/${slug}/${fileId}`} />
          </div>
        </Card>
      </div>

      <Card className="lg:sticky lg:top-24">
        <CardHeader title="Updates" />
        <ol className="space-y-5 p-5">
          {updates.map((event, index) => (
            <li key={event.id} className="flex gap-3">
              {index === 0 ? <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-brand-500" /> : <Clock className="mt-0.5 size-5 shrink-0 text-muted" />}
              <div className="min-w-0">
                <p className="font-medium text-foreground">{event.status_label ?? "Update"}</p>
                {event.body && <p className="mt-0.5 whitespace-pre-line text-sm text-muted">{event.body}</p>}
                {event.created_at && <p className="mt-1 text-xs text-muted">{formatDateTime(event.created_at)}</p>}
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
