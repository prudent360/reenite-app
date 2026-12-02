"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ExternalLink, ImagePlus, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ListInput } from "@/components/admin/workspace/form-controls";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { SwitchField, TextField, TextareaField } from "@/components/ui/form";
import { DotLoader } from "@/components/ui/loader";
import { deleteProgramme, removeProgrammeCover, saveProgramme, uploadProgrammeCover, type ProgrammeInput } from "@/lib/actions/scholarships";
import type { ScholarshipProgramme } from "@/lib/types";
import { uploadTooLarge } from "@/lib/uploads";

/** Lagos is UTC+1 all year (no daylight saving), so times typed here are sent with that offset. */
const LAGOS_OFFSET = "+01:00";

/** "2027-01-14T23:59" in Lagos time, for a datetime-local input. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

const fromLocalInput = (value: string) => (value ? `${value}:00${LAGOS_OFFSET}` : null);

/** The scholarship's page: what people read, the dates and whether it's live. */
export function ProgrammeForm({ programme }: { programme?: ScholarshipProgramme }) {
  const router = useRouter();
  const [form, setForm] = useState({
    title: programme?.title ?? "",
    slug: programme?.slug ?? "",
    summary: programme?.summary ?? "",
    description: programme?.description ?? "",
    places: programme?.places ? String(programme.places) : "",
    opens_at: toLocalInput(programme?.opens_at ?? null),
    closes_at: toLocalInput(programme?.closes_at ?? null),
    starts_on: programme?.starts_on ?? "",
    is_published: programme?.is_published ?? false,
  });
  const [benefits, setBenefits] = useState<string[]>(programme?.benefits ?? []);
  const [eligibility, setEligibility] = useState<string[]>(programme?.eligibility ?? []);
  const [tracks, setTracks] = useState<string[]>(programme?.tracks ?? []);
  const [faqs, setFaqs] = useState(programme?.faqs ?? []);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, startSaving] = useTransition();
  const [deleting, startDeleting] = useTransition();

  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const error = (key: string) => errors[key];

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const input: ProgrammeInput = {
      title: form.title,
      slug: form.slug.trim() || null,
      summary: form.summary.trim() || null,
      description: form.description.trim() || null,
      benefits,
      eligibility,
      faqs: faqs.filter((faq) => faq.question.trim() || faq.answer.trim()),
      tracks,
      places: form.places ? Number(form.places) : null,
      opens_at: fromLocalInput(form.opens_at),
      closes_at: fromLocalInput(form.closes_at),
      starts_on: form.starts_on || null,
      is_published: form.is_published,
    };
    startSaving(async () => {
      const result = await saveProgramme(programme?.id ?? null, input);
      if (result.ok) {
        setErrors({});
        toast.success(result.message ?? "Saved.");
        if (!programme && result.data) router.push(`/admin/scholarships/${result.data.id}/form?created=1`);
      } else {
        setErrors(result.errors ?? {});
        toast.error(result.message ?? "Please check the form.");
      }
    });
  }

  function remove() {
    if (!programme || !window.confirm(`Delete ${programme.title}? Unfinished drafts are deleted too. This can't be undone.`)) return;
    startDeleting(async () => {
      const result = await deleteProgramme(programme.id);
      if (result.ok) {
        toast.success(result.message ?? "Deleted.");
        router.push("/admin/scholarships");
      } else {
        toast.error(result.message ?? "Couldn't delete.");
      }
    });
  }

  return (
    <form onSubmit={submit} className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-start">
      <div className="space-y-6">
        <Card>
          <CardHeader title="About the scholarship" description="What applicants read on the scholarship's page." />
          <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
            <TextField label="Title" name="title" value={form.title} onChange={set("title")} error={error("title")} placeholder="e.g. Tech Scholarship 2027" className="sm:col-span-2" />
            <TextField
              label="Web address (optional)"
              name="slug"
              value={form.slug}
              onChange={set("slug")}
              error={error("slug")}
              hint={`reenite.com/scholarships/${form.slug || "made-from-the-title"}`}
              className="sm:col-span-2"
            />
            <TextField label="Summary" name="summary" value={form.summary} onChange={set("summary")} error={error("summary")} placeholder="One line shown in the list of scholarships" className="sm:col-span-2" />
            <TextareaField
              label="Description"
              name="description"
              rows={7}
              value={form.description}
              onChange={set("description")}
              error={error("description")}
              hint="Leave a blank line between paragraphs."
              className="sm:col-span-2"
            />
            <ListInput label="What's covered" value={benefits} onChange={setBenefits} placeholder="e.g. Free tuition for 12 weeks" />
            <ListInput label="Who can apply" value={eligibility} onChange={setEligibility} placeholder="e.g. Aged 18 to 30" />
            <div className="sm:col-span-2">
              <ListInput
                label="Tracks (optional)"
                value={tracks}
                onChange={setTracks}
                placeholder="e.g. Frontend development"
                hint="If you add tracks, applicants must choose one. You can filter applications by track."
              />
            </div>
          </div>
        </Card>

        <Card>
          <CardHeader title="Questions" description="Common questions shown at the bottom of the page." />
          <div className="space-y-4 p-5 sm:p-6">
            {faqs.map((faq, index) => (
              <div key={index} className="grid gap-3 rounded-xl border border-border p-4">
                <div className="flex items-start gap-2">
                  <TextField
                    label={`Question ${index + 1}`}
                    name={`faq-q-${index}`}
                    value={faq.question}
                    onChange={(event) => setFaqs(faqs.map((item, i) => (i === index ? { ...item, question: event.target.value } : item)))}
                    error={error(`faqs.${index}.question`)}
                    className="flex-1"
                  />
                  <Button variant="ghost" size="icon" className="mt-6" onClick={() => setFaqs(faqs.filter((_, i) => i !== index))} aria-label={`Remove question ${index + 1}`}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <TextareaField
                  label="Answer"
                  name={`faq-a-${index}`}
                  rows={3}
                  value={faq.answer}
                  onChange={(event) => setFaqs(faqs.map((item, i) => (i === index ? { ...item, answer: event.target.value } : item)))}
                  error={error(`faqs.${index}.answer`)}
                />
              </div>
            ))}
            <Button variant="outline" className="w-full border-dashed" onClick={() => setFaqs([...faqs, { question: "", answer: "" }])}>
              <Plus className="size-4" /> Add a question
            </Button>
          </div>
        </Card>
      </div>

      <div className="space-y-6 xl:sticky xl:top-24">
        <Card className="space-y-5 p-5">
          <TextField label="Applications open (optional)" name="opens_at" type="datetime-local" value={form.opens_at} onChange={set("opens_at")} error={error("opens_at")} hint="Empty: as soon as it's published." />
          <TextField label="Deadline" name="closes_at" type="datetime-local" value={form.closes_at} onChange={set("closes_at")} error={error("closes_at")} hint="Applications close automatically at this time (Lagos time)." />
          <TextField label="Programme starts (optional)" name="starts_on" type="date" value={form.starts_on} onChange={set("starts_on")} error={error("starts_on")} />
          <TextField label="Places (optional)" name="places" type="number" min={1} value={form.places} onChange={set("places")} error={error("places")} />
          <SwitchField
            label="Published"
            description="Shows the scholarship on the website. Turn off to hide it while you prepare."
            checked={form.is_published}
            onChange={(event) => setForm((current) => ({ ...current, is_published: event.target.checked }))}
          />
          <Button type="submit" className="w-full" disabled={saving}>
            {saving ? <DotLoader className="text-current" /> : programme ? "Save" : "Create and build the form"}
          </Button>
          {programme && (
            <div className="flex items-center justify-between gap-3 text-sm">
              {programme.is_published && (
                <a href={`/scholarships/${programme.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-medium text-brand-600 hover:underline">
                  <ExternalLink className="size-4" /> View page
                </a>
              )}
              <button type="button" onClick={remove} disabled={deleting} className="ml-auto inline-flex items-center gap-1.5 font-medium text-danger hover:underline">
                <Trash2 className="size-4" /> Delete
              </button>
            </div>
          )}
        </Card>
        {programme && <CoverCard programme={programme} />}
      </div>
    </form>
  );
}

function CoverCard({ programme }: { programme: ScholarshipProgramme }) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const tooLarge = uploadTooLarge(file, "The image");
    if (tooLarge) {
      toast.error(tooLarge);
      return;
    }
    const form = new FormData();
    form.set("cover", file);
    startTransition(async () => {
      const result = await uploadProgrammeCover(programme.id, form);
      if (result.ok) toast.success("Cover image updated.");
      else toast.error(result.errors?.cover?.[0] ?? result.message ?? "Couldn't upload the image.");
    });
  }

  return (
    <Card className="overflow-hidden">
      <div className="relative aspect-[16/9] bg-surface-muted">
        {programme.cover_url ? (
          <Image src={programme.cover_url} alt="" fill sizes="360px" className="object-cover" />
        ) : (
          <p className="flex size-full items-center justify-center text-sm text-muted">No cover image</p>
        )}
      </div>
      <div className="flex items-center gap-2 p-4">
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={upload} aria-label="Upload a cover image" />
        <Button variant="outline" size="sm" onClick={() => input.current?.click()} disabled={pending}>
          {pending ? <DotLoader className="text-current" /> : <ImagePlus className="size-4" />} {programme.cover_url ? "Replace" : "Add cover image"}
        </Button>
        {programme.cover_url && (
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() =>
              startTransition(async () => {
                const result = await removeProgrammeCover(programme.id);
                if (!result.ok) toast.error(result.message ?? "Couldn't remove the image.");
              })
            }
          >
            Remove
          </Button>
        )}
      </div>
      <p className="px-4 pb-4 text-xs text-muted">At least 800 by 400 pixels, up to 3MB.</p>
    </Card>
  );
}
