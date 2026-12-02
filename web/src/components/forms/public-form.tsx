"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { AlertCircle, Check, CheckCircle2, ChevronDown, Copy, MessageCircle, RotateCcw, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/card";
import { TextField } from "@/components/ui/form";
import { DotLoader } from "@/components/ui/loader";
import { submitFormResponse } from "@/lib/actions/forms";
import type { FormPage, FormPageField } from "@/lib/types";
import { cn } from "@/lib/utils";

type ScheduleDraft = { date: string; start: string; end: string; venue: string; activity: string };
type Answers = Record<string, string | string[] | ScheduleDraft[]>;
type Contact = { name: string; phone: string; email: string };

const inputClass =
  "w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-[15px] text-foreground placeholder:text-navy-400 transition-colors " +
  "focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15 aria-invalid:border-danger";

const emptyRow = (): ScheduleDraft => ({ date: "", start: "", end: "", venue: "", activity: "" });

/** Sections with their questions, numbered the way people see them (questions 1, 2, 3... across the form). */
function group(fields: FormPageField[]) {
  const sections: { heading: FormPageField | null; questions: { field: FormPageField; number: number }[] }[] = [];
  let number = 0;
  for (const field of fields) {
    if (field.type === "section") {
      sections.push({ heading: field, questions: [] });
      continue;
    }
    if (sections.length === 0) sections.push({ heading: null, questions: [] });
    sections[sections.length - 1]!.questions.push({ field, number: ++number });
  }
  return sections;
}

/** The error for a question, whichever part of it the API complained about (answers.schedule.1.date...). */
function errorFor(errors: Record<string, string[]>, key: string): string | undefined {
  const match = Object.entries(errors).find(([name]) => name === `answers.${key}` || name.startsWith(`answers.${key}.`));
  return match?.[1][0];
}

const noSubscription = () => () => {};

type Draft = { contact?: Contact; answers?: Answers };

function readDraft(raw: string | null): Draft {
  try {
    return (JSON.parse(raw ?? "null") as Draft | null) ?? {};
  } catch {
    return {};
  }
}

/**
 * A form page as people fill it in: their name and number, then each section as a card with
 * numbered questions. Answers are kept in the browser until sent, so a reload loses nothing.
 * Once sent, they can also pass the answers to us on WhatsApp.
 */
export function PublicForm({ form, whatsappNumber }: { form: FormPage; whatsappNumber: string }) {
  const storageKey = `reenite-form:${form.slug}`;
  // Anything typed before a reload lives in the browser, so the form waits for it there.
  const saved = useSyncExternalStore(noSubscription, () => window.localStorage.getItem(storageKey) ?? "", () => null);
  if (saved === null) return <div className="h-[600px] animate-pulse rounded-2xl bg-surface" />;

  return <FormBody form={form} whatsappNumber={whatsappNumber} storageKey={storageKey} draft={readDraft(saved || null)} />;
}

function FormBody({ form, whatsappNumber, storageKey, draft }: { form: FormPage; whatsappNumber: string; storageKey: string; draft: Draft }) {
  const fields = useMemo(() => form.fields ?? [], [form.fields]);
  const sections = useMemo(() => group(fields), [fields]);

  const [contact, setContact] = useState<Contact>(() => ({ name: "", phone: "", email: "", ...draft.contact }));
  const [answers, setAnswers] = useState<Answers>(() => draft.answers ?? {});
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [sent, setSent] = useState<{ reference: string; summary: string } | null>(null);
  const [sending, startSending] = useTransition();
  const topRef = useRef<HTMLDivElement>(null);

  // Keep the answers in the browser as they go, until they're sent.
  useEffect(() => {
    if (!sent) window.localStorage.setItem(storageKey, JSON.stringify({ contact, answers }));
  }, [storageKey, contact, answers, sent]);

  /** Drop the errors for whatever was just changed, so fixed answers stop showing red. */
  const clearError = (match: (name: string) => boolean) =>
    setErrors((current) => (Object.keys(current).some(match) ? Object.fromEntries(Object.entries(current).filter(([name]) => !match(name))) : current));
  const setAnswer = (key: string, value: Answers[string]) => {
    setAnswers((current) => ({ ...current, [key]: value }));
    clearError((name) => name === `answers.${key}` || name.startsWith(`answers.${key}.`));
  };
  const setDetail = (key: keyof Contact, value: string) => {
    setContact((current) => ({ ...current, [key]: value }));
    clearError((name) => name === key);
  };
  const schedule = (field: FormPageField): ScheduleDraft[] => {
    const rows = (answers[field.key] as ScheduleDraft[] | undefined) ?? [];
    return Array.from({ length: field.rows ?? 3 }, (_, index) => ({ ...emptyRow(), ...rows[index] }));
  };

  function clear() {
    if (!window.confirm("Clear all your answers?")) return;
    setContact({ name: "", phone: "", email: "" });
    setAnswers({});
    setErrors({});
    window.localStorage.removeItem(storageKey);
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const payload: Record<string, unknown> = {};
    for (const field of fields) {
      if (field.type === "section") continue;
      const value = field.type === "schedule" ? schedule(field) : answers[field.key];
      if (value !== undefined && value !== "") payload[field.key] = value;
    }
    startSending(async () => {
      const result = await submitFormResponse(form.slug, { name: contact.name, phone: contact.phone, email: contact.email.trim() || null, answers: payload, website });
      if (result.ok && result.data) {
        setErrors({});
        setSent(result.data);
        window.localStorage.removeItem(storageKey);
        topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      setErrors(result.errors ?? {});
      toast.error(result.errors && Object.keys(result.errors).length ? "Some answers need a second look." : (result.message ?? "We couldn't send your answers. Please try again."));
      // Take them to the first thing to fix.
      requestAnimationFrame(() => document.querySelector("[data-invalid=true]")?.scrollIntoView({ behavior: "smooth", block: "center" }));
    });
  }

  return (
    <div ref={topRef} className="scroll-mt-24">
      {sent ? <SentCard form={form} sent={sent} whatsappNumber={whatsappNumber} name={contact.name} /> : (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <div className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-8">
        <h2 className="text-lg font-semibold text-foreground">Your details</h2>
        <p className="mt-1 text-sm text-muted">So we know who the answers are from and can get back to you.</p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <TextField
            label="Your name"
            name="name"
            autoComplete="name"
            value={contact.name}
            onChange={(event) => setDetail("name", event.target.value)}
            error={errors.name}
            data-invalid={Boolean(errors.name)}
            placeholder="e.g. Chinedu Okafor / Sarah & David"
            className="sm:col-span-2"
          />
          <TextField
            label="Phone (WhatsApp)"
            name="phone"
            type="tel"
            autoComplete="tel"
            value={contact.phone}
            onChange={(event) => setDetail("phone", event.target.value)}
            error={errors.phone}
            data-invalid={Boolean(errors.phone)}
            placeholder="e.g. 0801 234 5678"
          />
          <TextField
            label="Email (optional)"
            name="email"
            type="email"
            autoComplete="email"
            value={contact.email}
            onChange={(event) => setDetail("email", event.target.value)}
            error={errors.email}
          />
        </div>
        {/* Hidden from people; bots that fill in every box give themselves away. */}
        <div aria-hidden className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Website
            <input tabIndex={-1} autoComplete="off" name="website" value={website} onChange={(event) => setWebsite(event.target.value)} />
          </label>
        </div>
      </div>

      {sections.map((section, sectionIndex) => (
        <section key={section.heading?.key ?? `section-${sectionIndex}`} className="rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-8">
          {section.heading && (
            <div className="mb-6 flex items-start gap-3 border-b border-border pb-4">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-navy-950 text-xs font-bold text-white">{String(sectionIndex + 1).padStart(2, "0")}</span>
              <div>
                <h2 className="text-lg font-semibold text-foreground">{section.heading.label}</h2>
                {section.heading.help_text && <p className="text-sm text-muted">{section.heading.help_text}</p>}
              </div>
            </div>
          )}
          <div className="space-y-7">
            {section.questions.map(({ field, number }) => (
              <Question
                key={field.key}
                field={field}
                number={number}
                value={field.type === "schedule" ? schedule(field) : answers[field.key]}
                error={errorFor(errors, field.key)}
                onChange={(value) => setAnswer(field.key, value)}
              />
            ))}
          </div>
        </section>
      ))}

      <div className="space-y-3 rounded-2xl border border-border bg-surface p-5 shadow-sm sm:p-8">
        {Object.keys(errors).length > 0 && (
          <Alert tone="danger" icon={AlertCircle}>
            Some answers need a second look. They&apos;re marked in red above.
          </Alert>
        )}
        <Button type="submit" size="lg" className="w-full" disabled={sending}>
          {sending ? <DotLoader /> : <Send className="size-5" />} Send my answers
        </Button>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <p>Next, you can also send them to us on WhatsApp.</p>
          <button type="button" onClick={clear} className="inline-flex items-center gap-1.5 font-medium hover:text-danger">
            <RotateCcw className="size-3.5" /> Clear form
          </button>
        </div>
      </div>
    </form>
      )}
    </div>
  );
}

function Question({ field, number, value, error, onChange }: { field: FormPageField; number: number; value: Answers[string] | undefined; error?: string; onChange: (value: Answers[string]) => void }) {
  const id = `q-${field.key}`;
  const multiple = field.type === "choices";
  const hint = field.help_text ?? (multiple ? "Select all that apply." : null);

  return (
    <div className="space-y-3" data-invalid={Boolean(error)}>
      <div>
        <label htmlFor={field.type === "choice" || multiple || field.type === "schedule" ? undefined : id} className="block text-[15px] font-semibold text-foreground">
          {number}. {field.label}
          {field.is_required && <span className="text-brand-600"> *</span>}
        </label>
        {hint && <p className="mt-0.5 text-sm text-muted">{hint}</p>}
      </div>

      {field.type === "choice" || multiple ? (
        <Chips field={field} value={value} multiple={multiple} onChange={onChange} />
      ) : field.type === "schedule" ? (
        <Schedule rows={value as ScheduleDraft[]} onChange={onChange} />
      ) : field.type === "select" ? (
        <div className="relative">
          <select id={id} value={(value as string) ?? ""} onChange={(event) => onChange(event.target.value)} aria-invalid={Boolean(error)} className={cn(inputClass, "appearance-none pr-10")}>
            <option value="">Choose one</option>
            {field.options.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
        </div>
      ) : field.type === "textarea" ? (
        <textarea id={id} rows={4} value={(value as string) ?? ""} onChange={(event) => onChange(event.target.value)} placeholder={field.placeholder ?? undefined} aria-invalid={Boolean(error)} className={inputClass} />
      ) : (
        <input
          id={id}
          type={{ number: "number", email: "email", phone: "tel", date: "date", time: "time" }[field.type as string] ?? "text"}
          value={(value as string) ?? ""}
          onChange={(event) => onChange(event.target.value)}
          placeholder={field.placeholder ?? undefined}
          aria-invalid={Boolean(error)}
          className={cn(inputClass, ["date", "time"].includes(field.type) && "sm:max-w-xs")}
        />
      )}

      {error && <p className="text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

/** Options as tappable chips: pick one (tap again to unpick) or pick any number. */
function Chips({ field, value, multiple, onChange }: { field: FormPageField; value: Answers[string] | undefined; multiple: boolean; onChange: (value: Answers[string]) => void }) {
  const picked = multiple ? ((value as string[] | undefined) ?? []) : value ? [value as string] : [];

  return (
    <div className="flex flex-wrap gap-2.5" role={multiple ? "group" : "radiogroup"} aria-label={field.label}>
      {field.options.map((option) => {
        const on = picked.includes(option);
        return (
          <button
            key={option}
            type="button"
            role={multiple ? "checkbox" : "radio"}
            aria-checked={on}
            onClick={() => {
              if (multiple) onChange(on ? picked.filter((item) => item !== option) : [...picked, option]);
              else onChange(on ? "" : option);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-xl border px-4 py-2.5 text-sm font-medium transition",
              on ? "border-navy-950 bg-navy-950 text-white shadow-sm dark:border-brand-500 dark:bg-brand-500" : "border-border bg-surface text-foreground hover:border-navy-400",
            )}
          >
            {on && <Check className="size-4" />}
            {option}
          </button>
        );
      })}
    </div>
  );
}

/** One card per day: date, start and end time, venue and the main activity. */
function Schedule({ rows, onChange }: { rows: ScheduleDraft[]; onChange: (value: ScheduleDraft[]) => void }) {
  const set = (index: number, part: keyof ScheduleDraft, value: string) => onChange(rows.map((row, i) => (i === index ? { ...row, [part]: value } : row)));
  const small = "mb-1 block text-[11px] font-semibold uppercase tracking-wider text-muted";

  return (
    <div className="space-y-3">
      {rows.map((row, index) => (
        <fieldset key={index} className="space-y-3 rounded-xl border border-border bg-surface-muted/60 p-4">
          <legend className="sr-only">Day {index + 1}</legend>
          <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-foreground">
            <span className="rounded border border-border bg-surface px-2 py-0.5">{index + 1}</span> Day {index + 1}
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <label>
              <span className={small}>Date</span>
              <input type="date" value={row.date} onChange={(event) => set(index, "date", event.target.value)} className={cn(inputClass, "py-2 text-sm")} />
            </label>
            <label>
              <span className={small}>Start time</span>
              <input type="time" value={row.start} onChange={(event) => set(index, "start", event.target.value)} className={cn(inputClass, "py-2 text-sm")} />
            </label>
            <label>
              <span className={small}>End time</span>
              <input type="time" value={row.end} onChange={(event) => set(index, "end", event.target.value)} className={cn(inputClass, "py-2 text-sm")} />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label>
              <span className={small}>Location / venue</span>
              <input value={row.venue} onChange={(event) => set(index, "venue", event.target.value)} placeholder="e.g. Ibom Hall, Uyo" className={cn(inputClass, "py-2 text-sm")} />
            </label>
            <label>
              <span className={small}>Main activity / highlights</span>
              <input value={row.activity} onChange={(event) => set(index, "activity", event.target.value)} placeholder="e.g. Opening ceremony" className={cn(inputClass, "py-2 text-sm")} />
            </label>
          </div>
        </fieldset>
      ))}
    </div>
  );
}

/** After sending: the reference, and the answers ready to send on WhatsApp or copy. */
function SentCard({ form, sent, whatsappNumber, name }: { form: FormPage; sent: { reference: string; summary: string }; whatsappNumber: string; name: string }) {
  const whatsappUrl = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(sent.summary)}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(sent.summary);
      toast.success("Answers copied.");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it instead.");
    }
  }

  return (
    <div className="space-y-5 rounded-2xl border border-border bg-surface p-6 text-center shadow-sm sm:p-10">
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-success-soft text-success">
        <CheckCircle2 className="size-7" />
      </span>
      <div>
        <h2 className="text-2xl font-semibold text-foreground">Thank you{name ? `, ${name.split(" ")[0]}` : ""}!</h2>
        <p className="mx-auto mt-2 max-w-lg text-muted">{form.success_message || "We have your answers and will be in touch soon."}</p>
        <p className="mt-3 text-sm text-muted">
          Your reference: <span className="font-mono font-semibold text-foreground">{sent.reference}</span>
        </p>
      </div>

      <div className="mx-auto grid max-w-md gap-3">
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-6 py-3.5 font-semibold text-white shadow-sm transition hover:bg-[#1ebe5b]"
        >
          <MessageCircle className="size-5" /> Also send on WhatsApp
        </a>
        <Button variant="outline" onClick={copy}>
          <Copy className="size-4" /> Copy my answers
        </Button>
      </div>

      <details className="group mx-auto max-w-xl rounded-xl border border-border bg-surface-muted/60 text-left">
        <summary className="flex cursor-pointer select-none items-center justify-between p-4 text-sm font-medium text-foreground">
          See what you sent
          <ChevronDown className="size-4 text-muted transition-transform group-open:rotate-180" />
        </summary>
        <pre className="max-h-80 overflow-y-auto whitespace-pre-wrap border-t border-border p-4 font-mono text-xs leading-relaxed text-foreground">{sent.summary}</pre>
      </details>
    </div>
  );
}
