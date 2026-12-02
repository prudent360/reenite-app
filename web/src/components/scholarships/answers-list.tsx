import { FileText } from "lucide-react";
import type { ScholarshipApplication } from "@/lib/types";
import { formatDate } from "@/lib/utils";

/**
 * An application's answers, read-only, under the form's section headings. `fileHref` builds the
 * download link for an uploaded file (the applicant and staff use different routes).
 */
export function AnswersList({ application, fileHref }: { application: ScholarshipApplication; fileHref: (fileId: number) => string }) {
  const fields = application.fields ?? [];
  const files = application.files ?? [];

  return (
    <dl className="space-y-5">
      {application.track && (
        <div>
          <dt className="text-sm font-medium text-muted">Track</dt>
          <dd className="mt-1 text-foreground">{application.track}</dd>
        </div>
      )}
      {fields.map((field) =>
        field.type === "section" ? (
          <h3 key={field.key} className="border-t border-border pt-5 text-sm font-semibold uppercase tracking-wide text-brand-600 first:border-0 first:pt-0">
            {field.label}
          </h3>
        ) : (
          <div key={field.key}>
            <dt className="text-sm font-medium text-muted">{field.label}</dt>
            <dd className="mt-1 whitespace-pre-line text-foreground">
              {(() => {
                if (field.type === "file") {
                  const file = files.find((item) => item.field_key === field.key);
                  return file ? (
                    <a href={fileHref(file.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-brand-600 hover:underline">
                      <FileText className="size-4" /> {file.original_name}
                    </a>
                  ) : (
                    <span className="text-muted">No file</span>
                  );
                }
                const value = application.answers[field.key];
                if (field.type === "checkbox") return value ? "Yes" : "No";
                if (value === null || value === undefined || value === "") return <span className="text-muted">Not answered</span>;
                if (field.type === "date") return formatDate(String(value));
                return String(value);
              })()}
            </dd>
          </div>
        ),
      )}
    </dl>
  );
}
