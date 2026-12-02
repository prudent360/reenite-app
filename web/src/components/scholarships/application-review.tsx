"use client";

import { useState, useTransition } from "react";
import { Lock, MessageSquare, RefreshCw, Send } from "lucide-react";
import { toast } from "sonner";
import { Badge, Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SelectField, SwitchField, TextareaField } from "@/components/ui/form";
import { DotLoader } from "@/components/ui/loader";
import { addApplicationNote, changeApplicationStatus } from "@/lib/actions/scholarships";
import { REVIEW_STATUSES, STATUS_STYLES } from "@/lib/scholarship-status";
import type { ScholarshipApplication, ScholarshipStatus } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

/** Staff side panel on one application: change its status (and tell the applicant), add notes, see history. */
export function ApplicationReview({ application }: { application: ScholarshipApplication }) {
  const draft = application.status === "draft";
  const [status, setStatus] = useState<ScholarshipStatus>(draft ? "submitted" : application.status);
  const [message, setMessage] = useState("");
  const [notify, setNotify] = useState(true);
  const [note, setNote] = useState("");
  const [saving, startSaving] = useTransition();
  const [noting, startNoting] = useTransition();
  const style = STATUS_STYLES[application.status];

  function saveStatus() {
    startSaving(async () => {
      const result = await changeApplicationStatus(application.id, { status, message: message.trim() || null, notify });
      if (result.ok) {
        toast.success(notify ? "Status updated. The applicant has been emailed." : "Status updated.");
        setMessage("");
      } else {
        toast.error(result.message ?? "Couldn't update the status.");
      }
    });
  }

  function saveNote() {
    if (!note.trim()) return;
    startNoting(async () => {
      const result = await addApplicationNote(application.id, note);
      if (result.ok) {
        setNote("");
        toast.success("Note added.");
      } else {
        toast.error(result.errors?.body?.[0] ?? result.message ?? "Couldn't add the note.");
      }
    });
  }

  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm font-semibold text-foreground">Status</p>
          <Badge tone={style.tone}>{style.label}</Badge>
        </div>
        {draft ? (
          <p className="text-sm text-muted">This application hasn&apos;t been submitted yet, so it can&apos;t be reviewed.</p>
        ) : (
          <>
            <SelectField label="Move to" name="status" value={status} onChange={(event) => setStatus(event.target.value as ScholarshipStatus)}>
              {REVIEW_STATUSES.map((value) => (
                <option key={value} value={value}>
                  {STATUS_STYLES[value].label}
                </option>
              ))}
            </SelectField>
            <TextareaField
              label="Message to the applicant (optional)"
              name="message"
              rows={4}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder={STATUS_STYLES[status].message}
              hint="Empty: the standard message shown here is sent. Add interview times or next steps."
            />
            <SwitchField name="notify" label="Email the applicant" checked={notify} onChange={(event) => setNotify(event.target.checked)} />
            <Button className="w-full" onClick={saveStatus} disabled={saving || status === application.status}>
              {saving ? <DotLoader className="text-current" /> : status === application.status ? `Already ${STATUS_STYLES[status].label.toLowerCase()}` : `Move to ${STATUS_STYLES[status].label}`}
            </Button>
          </>
        )}
      </Card>

      <Card>
        <CardHeader title="Notes and history" description="Notes are for staff only. Applicants never see them." />
        <div className="space-y-3 border-b border-border p-5">
          <TextareaField label="Add a note" name="note" rows={3} value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. Strong portfolio, invite to interview" />
          <Button variant="outline" size="sm" onClick={saveNote} disabled={noting || !note.trim()}>
            {noting ? <DotLoader className="text-current" /> : <Send className="size-4" />} Add note
          </Button>
        </div>
        <ol className="space-y-4 p-5">
          {(application.events ?? []).map((event) => (
            <li key={event.id} className="flex gap-3">
              <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-muted text-muted">
                {event.type === "note" ? <Lock className="size-3.5" /> : event.type === "status" ? <RefreshCw className="size-3.5" /> : <MessageSquare className="size-3.5" />}
              </span>
              <div className="min-w-0 text-sm">
                <p className="font-medium text-foreground">
                  {event.type === "note" ? "Note" : event.type === "submitted" ? "Submitted" : `Moved to ${event.status_label}`}
                  {event.by && <span className="font-normal text-muted"> · {event.by}</span>}
                </p>
                {event.body && <p className="mt-0.5 whitespace-pre-line text-muted">{event.type === "status" ? `Sent: “${event.body}”` : event.body}</p>}
                {event.type === "status" && !event.body && <p className="mt-0.5 text-muted">Applicant not emailed.</p>}
                {event.created_at && <p className="mt-1 text-xs text-muted">{formatDateTime(event.created_at)}</p>}
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
