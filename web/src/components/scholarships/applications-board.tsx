"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, Inbox } from "lucide-react";
import { toast } from "sonner";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SelectField, SwitchField, TextareaField } from "@/components/ui/form";
import { DotLoader } from "@/components/ui/loader";
import { bulkApplicationStatus } from "@/lib/actions/scholarships";
import { REVIEW_STATUSES, STATUS_STYLES } from "@/lib/scholarship-status";
import type { ScholarshipApplication, ScholarshipStatus } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

/**
 * A programme's applications as a table, with tick boxes to move several at once
 * (e.g. shortlist the best ten, or tell everyone else they weren't selected).
 */
export function ApplicationsBoard({ programmeId, applications, drafts }: { programmeId: number; applications: ScholarshipApplication[]; drafts: boolean }) {
  const [selected, setSelected] = useState<number[]>([]);
  const [status, setStatus] = useState<ScholarshipStatus>("shortlisted");
  const [message, setMessage] = useState("");
  const [notify, setNotify] = useState(true);
  const [pending, startTransition] = useTransition();

  const visibleIds = applications.map((application) => application.id);
  const shown = selected.filter((id) => visibleIds.includes(id));
  const allChosen = shown.length > 0 && shown.length === applications.length;
  const toggle = (id: number) => setSelected((current) => (current.includes(id) ? current.filter((other) => other !== id) : [...current, id]));

  function move() {
    const count = shown.length;
    if (!window.confirm(`Move ${count} application${count === 1 ? "" : "s"} to ${STATUS_STYLES[status].label}?${notify ? " Each applicant will be emailed." : ""}`)) return;
    startTransition(async () => {
      const result = await bulkApplicationStatus(programmeId, { ids: shown, status, message: message.trim() || null, notify });
      if (result.ok) {
        toast.success(result.message ?? "Updated.");
        setSelected([]);
        setMessage("");
      } else {
        toast.error(result.message ?? "Couldn't update the applications.");
      }
    });
  }

  if (applications.length === 0) {
    return (
      <Card>
        <EmptyState icon={Inbox} title={drafts ? "No unfinished applications" : "No applications here yet"} description="Applications appear here as people submit them." />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {!drafts && shown.length > 0 && (
        <Card className="space-y-4 border-brand-500/40 p-4">
          <p className="text-sm font-semibold text-foreground">
            {shown.length} selected
            <button type="button" onClick={() => setSelected([])} className="ml-3 text-xs font-medium text-muted hover:text-foreground">
              Clear
            </button>
          </p>
          <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
            <SelectField label="Move to" name="bulk-status" value={status} onChange={(event) => setStatus(event.target.value as ScholarshipStatus)}>
              {REVIEW_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {STATUS_STYLES[value].label}
                </option>
              ))}
            </SelectField>
            <TextareaField
              label="Message to applicants (optional)"
              name="bulk-message"
              rows={2}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={STATUS_STYLES[status].message}
              hint="Empty: the standard message shown here is sent."
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <SwitchField name="bulk-notify" label="Email the applicants" checked={notify} onChange={(event) => setNotify(event.target.checked)} />
            <Button onClick={move} disabled={pending}>
              {pending ? <DotLoader className="text-current" /> : `Move ${shown.length}`}
            </Button>
          </div>
        </Card>
      )}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-surface-muted/60 text-left text-xs font-semibold uppercase tracking-wide text-muted">
              <tr>
                {!drafts && (
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      aria-label="Select all on this page"
                      checked={allChosen}
                      onChange={() => setSelected(allChosen ? [] : visibleIds)}
                      className="size-4 accent-[#f05a28]"
                    />
                  </th>
                )}
                <th className="px-4 py-3">Applicant</th>
                <th className="px-4 py-3">Track</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">{drafts ? "Last saved" : "Submitted"}</th>
                <th className="w-10 px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {applications.map((application) => {
                const style = STATUS_STYLES[application.status];
                return (
                  <tr key={application.id} className="hover:bg-surface-muted/40">
                    {!drafts && (
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${application.applicant?.name}`}
                          checked={shown.includes(application.id)}
                          onChange={() => toggle(application.id)}
                          className="size-4 accent-[#f05a28]"
                        />
                      </td>
                    )}
                    <td className="px-4 py-3">
                      <Link href={`/admin/scholarships/applications/${application.id}`} className="font-semibold text-foreground hover:underline">
                        {application.applicant?.name}
                      </Link>
                      <p className="text-xs text-muted">
                        {application.applicant?.email}
                        {application.reference ? ` · ${application.reference}` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-foreground">{application.track ?? <span className="text-muted">-</span>}</td>
                    <td className="px-4 py-3">
                      <Badge tone={style.tone}>{style.label}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-muted">{formatDateTime(drafts ? application.updated_at : application.submitted_at)}</td>
                    <td className="px-4 py-3">
                      <Link href={`/admin/scholarships/applications/${application.id}`} aria-label={`Open ${application.applicant?.name}'s application`} className="text-muted hover:text-foreground">
                        <ArrowRight className="size-4" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
