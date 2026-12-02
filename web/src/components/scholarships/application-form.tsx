"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Check, CloudUpload, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { removeApplicationFile, saveApplication, submitApplication, uploadApplicationFile } from "@/lib/actions/scholarships";
import type { ScholarshipApplication, ScholarshipField, ScholarshipProgramme } from "@/lib/types";
import { uploadTooLarge } from "@/lib/uploads";
import { cn, formatDateTime } from "@/lib/utils";
import { Alert, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { SelectField, TextField, TextareaField } from "@/components/ui/form";

type Answers = Record<string, unknown>;
type Step = { title: string; fields: ScholarshipField[] };
type FileRecord = NonNullable<ScholarshipApplication["files"]>[number];

/** Answers are saved this long after the applicant stops typing. */
const AUTOSAVE_MS = 1500;

function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed === "" ? 0 : trimmed.split(/\s+/u).length;
}

/** The form split into steps at each section heading. Questions before the first heading form step one. */
function toSteps(fields: ScholarshipField[]): Step[] {
  const steps: Step[] = [];
  for (const field of fields) {
    if (field.type === "section") {
      steps.push({ title: field.label, fields: [] });
    } else {
      if (steps.length === 0) steps.push({ title: "Your application", fields: [] });
      steps[steps.length - 1]!.fields.push(field);
    }
  }
  return steps.length > 0 ? steps : [{ title: "Your application", fields: [] }];
}

/**
 * The applicant's application: one step per section, saved automatically as they go, so they
 * can leave and come back. Submitting checks everything and locks it.
 */
export function ApplicationForm({ programme, application }: { programme: ScholarshipProgramme; application: ScholarshipApplication | null }) {
  const fields = useMemo(() => programme.form_fields ?? [], [programme.form_fields]);
  const steps = useMemo(() => toSteps(fields), [fields]);
  const tracks = programme.tracks;

  const [answers, setAnswers] = useState<Answers>(() => ({ ...(application?.answers ?? {}) }));
  const [track, setTrack] = useState<string>(application?.track ?? "");
  const [files, setFiles] = useState<FileRecord[]>(application?.files ?? []);
  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(application?.updated_at ?? null);
  const [dirty, setDirty] = useState(false);
  const [saving, startSaving] = useTransition();
  const [submitting, startSubmit] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const payload = () => ({
    track: track || null,
    answers: Object.fromEntries(
      fields.filter((field) => field.type !== "section" && field.type !== "file").map((field) => [field.key, answers[field.key] === "" ? null : (answers[field.key] ?? null)]),
    ),
  });

  function save() {
    if (timer.current) clearTimeout(timer.current);
    startSaving(async () => {
      const result = await saveApplication(programme.slug, payload());
      if (result.ok) {
        setDirty(false);
        setSavedAt(result.data?.updated_at ?? new Date().toISOString());
        // Only clear errors for answers that are now fine as drafts.
        setErrors((current) => Object.fromEntries(Object.entries(current).filter(([key]) => result.errors?.[key])));
      } else {
        setErrors(result.errors ?? {});
        if (!result.errors) toast.error(result.message ?? "We couldn't save your answers.");
      }
    });
  }

  // Autosave a moment after the last change.
  useEffect(() => {
    if (!dirty) return;
    timer.current = setTimeout(save, AUTOSAVE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- save reads the latest answers when it runs
  }, [answers, track, dirty]);

  // Warn before leaving with changes not yet saved.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set = (key: string, value: unknown) => {
    setAnswers((current) => ({ ...current, [key]: value }));
    setDirty(true);
  };

  function go(next: number) {
    if (dirty) save();
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function submit() {
    if (!window.confirm("Submit your application? You won't be able to change your answers afterwards.")) return;
    setMessage(null);
    if (timer.current) clearTimeout(timer.current);
    startSubmit(async () => {
      const result = await submitApplication(programme.slug, payload());
      if (result.ok) {
        setDirty(false);
        toast.success("Application submitted. Good luck!");
        return;
      }
      const found = result.errors ?? {};
      setErrors(found);
      setMessage(result.message && !result.errors ? result.message : "Some answers need attention before you can submit.");
      // Jump to the first step with a problem.
      const keys = Object.keys(found).map((key) => key.replace(/^answers\./, ""));
      const first = keys.includes("track") ? 0 : steps.findIndex((item) => item.fields.some((field) => keys.includes(field.key)));
      if (first >= 0) setStep(first);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  const current = steps[step]!;
  const last = step === steps.length - 1;
  const stepHasError = (index: number) =>
    (index === 0 && Boolean(errors.track)) || steps[index]!.fields.some((field) => Boolean(errors[`answers.${field.key}`]));

  return (
    <div className="grid gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
      {/* Steps */}
      <nav aria-label="Application steps" className="lg:sticky lg:top-24">
        <ol className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
          {steps.map((item, index) => (
            <li key={`${item.title}-${index}`} className="shrink-0">
              <button
                type="button"
                onClick={() => go(index)}
                aria-current={index === step ? "step" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition",
                  index === step ? "bg-navy-950 text-white" : "text-muted hover:bg-surface-muted hover:text-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                    stepHasError(index) ? "bg-danger text-white" : index === step ? "bg-brand-500 text-white" : "bg-surface-muted text-foreground ring-1 ring-border",
                  )}
                >
                  {stepHasError(index) ? "!" : index + 1}
                </span>
                <span className="whitespace-nowrap lg:whitespace-normal">{item.title}</span>
              </button>
            </li>
          ))}
        </ol>
        <p className="mt-3 hidden items-center gap-1.5 px-3 text-xs text-muted lg:flex" aria-live="polite">
          {saving ? (
            <>
              <Loader2 className="size-3.5 animate-spin" /> Saving…
            </>
          ) : dirty ? (
            "Unsaved changes"
          ) : savedAt ? (
            <>
              <Check className="size-3.5 text-success" /> Saved {formatDateTime(savedAt)}
            </>
          ) : (
            "Your answers save automatically."
          )}
        </p>
      </nav>

      <Card>
        <div className="border-b border-border px-5 py-4 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">
            Step {step + 1} of {steps.length}
          </p>
          <h2 className="mt-1 text-xl font-semibold text-foreground">{current.title}</h2>
        </div>
        <div className="space-y-6 p-5 sm:p-6">
          {message && (
            <Alert tone="danger" icon={AlertCircle}>
              {message}
            </Alert>
          )}

          {step === 0 && tracks.length > 0 && (
            <fieldset data-field="track">
              <legend className="text-sm font-medium text-foreground">Which track are you applying for? *</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {tracks.map((option) => (
                  <label key={option} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm", track === option ? "border-brand-500 bg-brand-50/50" : "border-border")}>
                    <input
                      type="radio"
                      name="track"
                      value={option}
                      checked={track === option}
                      onChange={() => {
                        setTrack(option);
                        setDirty(true);
                      }}
                      className="size-4 accent-[#f05a28]"
                    />
                    {option}
                  </label>
                ))}
              </div>
              {errors.track && <p className="mt-1.5 text-[13px] text-danger">{errors.track[0]}</p>}
            </fieldset>
          )}

          {current.fields.length === 0 && !(step === 0 && tracks.length > 0) && <p className="text-sm text-muted">Nothing to fill in here.</p>}

          {current.fields.map((field) => (
            <div key={field.key} data-field={field.key}>
              {field.type === "file" ? (
                <FileQuestion
                  field={field}
                  slug={programme.slug}
                  file={files.find((item) => item.field_key === field.key)}
                  error={errors[`answers.${field.key}`]}
                  onChange={(next) => {
                    setFiles(next);
                    setErrors(({ [`answers.${field.key}`]: _cleared, ...rest }) => rest);
                  }}
                />
              ) : (
                <Question field={field} value={answers[field.key]} onChange={(value) => set(field.key, value)} error={errors[`answers.${field.key}`]} />
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Button variant="ghost" onClick={() => go(step - 1)} disabled={step === 0}>
            <ArrowLeft className="size-4" /> Back
          </Button>
          {last ? (
            <div className="flex flex-col items-stretch gap-2 sm:items-end">
              <Button size="lg" onClick={submit} disabled={submitting}>
                {submitting ? <DotLoader className="text-current" /> : "Submit application"}
              </Button>
              {programme.closes_at && <p className="text-xs text-muted">Deadline: {formatDateTime(programme.closes_at)}</p>}
            </div>
          ) : (
            <Button onClick={() => go(step + 1)}>
              Next <ArrowRight className="size-4" />
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

function Question({ field, value, onChange, error }: { field: ScholarshipField; value: unknown; onChange: (value: unknown) => void; error?: string[] }) {
  const label = `${field.label}${field.is_required ? " *" : ""}`;
  const text = String(value ?? "");
  const words = field.max_words ? wordCount(text) : 0;
  const counter = field.max_words ? (
    <span className={cn(words > field.max_words ? "font-semibold text-danger" : "text-muted")}>
      {words} / {field.max_words} words
    </span>
  ) : null;
  const hint =
    field.help_text || counter ? (
      <span className="flex flex-wrap justify-between gap-2">
        <span>{field.help_text}</span>
        {counter}
      </span>
    ) : undefined;
  const common = { name: field.key, error, hint };

  switch (field.type) {
    case "textarea":
      return <TextareaField label={label} rows={6} placeholder={field.placeholder ?? undefined} value={text} onChange={(event) => onChange(event.target.value)} {...common} />;
    case "select":
      return (
        <SelectField label={label} value={text} onChange={(event) => onChange(event.target.value)} {...common}>
          <option value="">Choose…</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </SelectField>
      );
    case "radio":
      return (
        <fieldset>
          <legend className="text-sm font-medium text-foreground">{label}</legend>
          {field.help_text && <p className="text-[13px] text-muted">{field.help_text}</p>}
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {field.options.map((option) => (
              <label key={option} className={cn("flex cursor-pointer items-center gap-3 rounded-xl border p-3 text-sm", value === option ? "border-brand-500 bg-brand-50/50" : "border-border")}>
                <input type="radio" name={field.key} value={option} checked={value === option} onChange={() => onChange(option)} className="size-4 accent-[#f05a28]" />
                {option}
              </label>
            ))}
          </div>
          {error && <p className="mt-1.5 text-[13px] text-danger">{error[0]}</p>}
        </fieldset>
      );
    case "checkbox":
      return (
        <div>
          <label className="flex cursor-pointer items-start gap-3 text-sm text-foreground">
            <input type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} className="mt-0.5 size-4 accent-[#f05a28]" />
            <span>
              {label}
              {field.help_text && <span className="block text-[13px] text-muted">{field.help_text}</span>}
            </span>
          </label>
          {error && <p className="mt-1.5 text-[13px] text-danger">{error[0]}</p>}
        </div>
      );
    default:
      return (
        <TextField
          label={label}
          type={field.type === "email" ? "email" : field.type === "number" ? "number" : field.type === "date" ? "date" : field.type === "phone" ? "tel" : "text"}
          placeholder={field.placeholder ?? undefined}
          value={text}
          onChange={(event) => onChange(event.target.value)}
          {...common}
        />
      );
  }
}

/** A file question: uploads straight away (which also saves the draft), with the file shown once in. */
function FileQuestion({
  field,
  slug,
  file,
  error,
  onChange,
}: {
  field: ScholarshipField;
  slug: string;
  file?: FileRecord;
  error?: string[];
  onChange: (files: FileRecord[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);

  function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    const tooLarge = uploadTooLarge(chosen, "The file");
    if (tooLarge) {
      setProblem(tooLarge);
      return;
    }
    setProblem(null);
    const form = new FormData();
    form.set("file", chosen);
    form.set("field_key", field.key);
    startTransition(async () => {
      const result = await uploadApplicationFile(slug, form);
      if (result.ok && result.data) {
        onChange(result.data.files ?? []);
      } else {
        setProblem(result.errors?.file?.[0] ?? result.errors?.field_key?.[0] ?? result.message ?? "We couldn't upload that file.");
      }
    });
  }

  function remove() {
    if (!file) return;
    startTransition(async () => {
      const result = await removeApplicationFile(slug, file.id);
      if (result.ok && result.data) onChange(result.data.files ?? []);
      else toast.error(result.message ?? "We couldn't remove the file.");
    });
  }

  const shown = problem ?? error?.[0];

  return (
    <div>
      <p className="text-sm font-medium text-foreground">
        {field.label}
        {field.is_required && " *"}
      </p>
      {field.help_text && <p className="text-[13px] text-muted">{field.help_text}</p>}
      <input ref={input} type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,.webp" className="sr-only" onChange={upload} aria-label={`Upload ${field.label}`} />
      {file ? (
        <div className="mt-2 flex items-center gap-3 rounded-xl border border-border bg-surface-muted/50 p-3 text-sm">
          <FileText className="size-5 shrink-0 text-brand-500" />
          <a href={`/files/scholarships/${slug}/${file.id}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-medium text-foreground hover:underline">
            {file.original_name}
          </a>
          <Button variant="ghost" size="sm" onClick={() => input.current?.click()} disabled={pending}>
            Replace
          </Button>
          <Button variant="ghost" size="sm" onClick={remove} disabled={pending} aria-label={`Remove ${file.original_name}`}>
            <Trash2 className="size-4" />
          </Button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => input.current?.click()}
          disabled={pending}
          className={cn(
            "mt-2 flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-6 text-sm transition hover:border-brand-500",
            shown ? "border-danger" : "border-border",
          )}
        >
          {pending ? <DotLoader /> : <CloudUpload className="size-6 text-brand-500" />}
          <span className="font-medium text-foreground">{pending ? "Uploading…" : "Choose a file"}</span>
          <span className="text-xs text-muted">PDF, Word or image, up to 3MB</span>
        </button>
      )}
      {pending && file && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs text-muted">
          <Upload className="size-3.5" /> Uploading…
        </p>
      )}
      {shown && <p className="mt-1.5 text-[13px] text-danger">{shown}</p>}
    </div>
  );
}
