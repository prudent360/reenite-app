"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Copy, MessageCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { DotLoader } from "@/components/ui/loader";
import { deleteFormResponse } from "@/lib/actions/forms";
import type { FormPageField, FormResponse, ScheduleRow } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { Private } from "@/components/ui/private";

const time = (value: string | null) => {
  if (!value) return null;
  const [hours, minutes] = value.split(":").map(Number);
  const suffix = hours! >= 12 ? "pm" : "am";
  return `${((hours! + 11) % 12) + 1}:${String(minutes).padStart(2, "0")}${suffix}`;
};

/** "0801 234 5678" -> "2348012345678", for a wa.me link. Numbers already in international form are kept. */
function internationalPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("0") ? `234${digits.slice(1)}` : digits;
}

function Answer({ field, value }: { field: FormPageField; value: unknown }) {
  if (value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0)) {
    return <p className="text-sm italic text-muted">Not answered</p>;
  }
  if (field.type === "choices") {
    return (
      <ul className="flex flex-wrap gap-1.5">
        {(value as string[]).map((item) => (
          <li key={item} className="rounded-lg bg-navy-50 px-2.5 py-1 text-sm font-medium text-foreground dark:bg-navy-900">
            {item}
          </li>
        ))}
      </ul>
    );
  }
  if (field.type === "schedule") {
    return (
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="bg-surface-muted text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="px-3 py-2">Day</th>
              <th className="px-3 py-2">Date</th>
              <th className="px-3 py-2">Time</th>
              <th className="px-3 py-2">Venue</th>
              <th className="px-3 py-2">Activity</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(value as ScheduleRow[]).map((row) => (
              <tr key={row.day}>
                <td className="px-3 py-2 font-semibold">{row.day}</td>
                <td className="px-3 py-2">{row.date ? formatDate(row.date) : "—"}</td>
                <td className="px-3 py-2">{[time(row.start), time(row.end)].filter(Boolean).join(" to ") || "—"}</td>
                <td className="px-3 py-2">{row.venue ?? "—"}</td>
                <td className="px-3 py-2">{row.activity ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  const text = field.type === "date" ? formatDate(String(value)) : field.type === "time" ? time(String(value)) : String(value);
  return <p className="whitespace-pre-wrap text-[15px] text-foreground">{text}</p>;
}

/** One response: who sent it, every answer under its section, and ways to reply. */
export function ResponseView({ formId, response }: { formId: number; response: FormResponse }) {
  const router = useRouter();
  const [deleting, startDeleting] = useTransition();
  let section = 0;
  let question = 0;

  async function copy() {
    try {
      await navigator.clipboard.writeText(response.summary ?? "");
      toast.success("Copied.");
    } catch {
      toast.error("Couldn't copy.");
    }
  }

  function remove() {
    if (!window.confirm(`Delete ${response.name}'s response? This can't be undone.`)) return;
    startDeleting(async () => {
      const result = await deleteFormResponse(formId, response.id);
      if (result.ok) {
        toast.success(result.message ?? "Deleted.");
        router.push(`/admin/forms/${formId}/responses`);
      } else {
        toast.error(result.message ?? "Couldn't delete.");
      }
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px] xl:items-start">
      <Card>
        <CardHeader title="Answers" description={response.created_at ? `Sent ${formatDate(response.created_at)}` : undefined} />
        <div className="space-y-6 p-5 sm:p-6">
          {response.fields.map((field) => {
            if (field.type === "section") {
              section++;
              return (
                <h3 key={field.key} className="border-b border-border pb-2 pt-2 text-sm font-bold uppercase tracking-wider text-foreground first:pt-0">
                  {String(section).padStart(2, "0")}. {field.label}
                </h3>
              );
            }
            question++;
            return (
              <div key={field.key} className="space-y-1.5">
                <p className="text-sm font-semibold text-muted">
                  {question}. {field.label}
                </p>
                <div data-private>
                  <Answer field={field} value={response.answers[field.key]} />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="space-y-6 xl:sticky xl:top-24">
        <Card>
          <CardHeader title={<Private>{response.name}</Private>} description={response.reference ?? undefined} />
          <dl className="space-y-3 px-5 pb-5 text-sm">
            <div>
              <dt className="text-xs text-muted">Phone</dt>
              <dd className="font-medium text-foreground">
                <a href={`tel:${response.phone.replace(/\s/g, "")}`} className="hover:underline">
                  {response.phone}
                </a>
              </dd>
            </div>
            {response.email && (
              <div>
                <dt className="text-xs text-muted">Email</dt>
                <dd className="font-medium text-foreground">
                  <a href={`mailto:${response.email}`} className="break-all hover:underline">
                    {response.email}
                  </a>
                </dd>
              </div>
            )}
          </dl>
          <div className="grid gap-2 border-t border-border p-4">
            <a
              href={`https://wa.me/${internationalPhone(response.phone)}?text=${encodeURIComponent(`Hi ${response.name.split(" ")[0]}, thanks for your answers (${response.reference}). `)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1ebe5b]"
            >
              <MessageCircle className="size-4" /> Reply on WhatsApp
            </a>
            <Button variant="outline" size="sm" onClick={copy}>
              <Copy className="size-4" /> Copy as text
            </Button>
            <Button variant="ghost" size="sm" className="text-danger" onClick={remove} disabled={deleting}>
              {deleting ? <DotLoader /> : <Trash2 className="size-4" />} Delete response
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
