"use client";

import { useEffect, useState, useTransition } from "react";
import {
  AlertCircle,
  AlignLeft,
  AtSign,
  Calendar,
  CheckSquare,
  ChevronDown,
  CircleDot,
  Hash,
  Heading,
  ListFilter,
  Phone,
  Plus,
  Type,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { RowActions, SaveBar } from "@/components/admin/catalogue/form-builder";
import { Alert, Badge, Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SelectField, SwitchField, TextField, TextareaField } from "@/components/ui/form";
import { saveScholarshipFields } from "@/lib/actions/scholarships";
import type { ScholarshipField, ScholarshipFieldType } from "@/lib/types";
import { cn } from "@/lib/utils";

const TYPES: { name: ScholarshipFieldType; label: string; icon: LucideIcon }[] = [
  { name: "section", label: "Section heading (new step)", icon: Heading },
  { name: "text", label: "Short text", icon: Type },
  { name: "textarea", label: "Long text", icon: AlignLeft },
  { name: "radio", label: "Multiple choice", icon: CircleDot },
  { name: "select", label: "Dropdown", icon: ListFilter },
  { name: "checkbox", label: "Yes / no (tick box)", icon: CheckSquare },
  { name: "file", label: "File upload", icon: Upload },
  { name: "email", label: "Email", icon: AtSign },
  { name: "phone", label: "Phone", icon: Phone },
  { name: "number", label: "Number", icon: Hash },
  { name: "date", label: "Date", icon: Calendar },
];

const needsOptions = (type: ScholarshipFieldType) => type === "select" || type === "radio";
const takesWordLimit = (type: ScholarshipFieldType) => type === "text" || type === "textarea";
const takesPlaceholder = (type: ScholarshipFieldType) => ["text", "textarea", "number", "email", "phone"].includes(type);

/** "Why do you want this?" -> "why_do_you_want_this", unique within the form. */
function keyFromLabel(label: string, taken: string[]): string {
  let base = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 50);
  if (!base) base = "question";
  if (/^\d/.test(base)) base = `q_${base}`;
  let key = base;
  for (let suffix = 2; taken.includes(key); suffix++) key = `${base}_${suffix}`;
  return key;
}

type Row = ScholarshipField & { uid: string; keyTouched: boolean };
let uidCounter = 0;
const nextUid = () => `q-${++uidCounter}`;
const toRows = (fields: ScholarshipField[]): Row[] => fields.map((field) => ({ ...field, uid: nextUid(), keyTouched: true }));

/**
 * Builds a scholarship's application form. Section headings split it into steps for applicants.
 * Applications already submitted keep the questions they answered; drafts follow the latest form.
 */
export function ScholarshipFormBuilder({ programmeId, initial, submittedCount }: { programmeId: number; initial: ScholarshipField[]; submittedCount: number }) {
  const [rows, setRows] = useState<Row[]>(() => toRows(initial));
  const [dirty, setDirty] = useState(false);
  const [openUid, setOpenUid] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [rowErrors, setRowErrors] = useState<Record<string, Record<string, string>>>({});
  const [listError, setListError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (next: Row[]) => {
    setRows(next);
    setDirty(true);
  };
  const update = (uid: string, patch: Partial<Row>) => change(rows.map((row) => (row.uid === uid ? { ...row, ...patch } : row)));
  const move = (uid: string, direction: -1 | 1) => {
    const index = rows.findIndex((row) => row.uid === uid);
    const target = index + direction;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target]!, next[index]!];
    change(next);
  };

  function add(type: ScholarshipFieldType) {
    const uid = nextUid();
    change([
      ...rows,
      {
        uid,
        key: keyFromLabel(type === "section" ? "section" : type, rows.map((row) => row.key)),
        label: "",
        type,
        options: needsOptions(type) ? ["Option 1", "Option 2"] : [],
        placeholder: null,
        help_text: null,
        is_required: type !== "section",
        max_words: null,
        keyTouched: false,
      },
    ]);
    setOpenUid(uid);
    setPicking(false);
  }

  function save() {
    setListError(null);
    startSaving(async () => {
      const result = await saveScholarshipFields(
        programmeId,
        rows.map(({ uid: _uid, keyTouched: _touched, ...field }) => ({ ...field, options: field.options.map((option) => option.trim()).filter(Boolean) })),
      );
      if (result.ok) {
        setRowErrors({});
        setDirty(false);
        // Fresh ids for new questions, so the next save updates rather than recreates them.
        if (result.data?.form_fields) setRows(toRows(result.data.form_fields));
        toast.success("Application form saved.");
        return;
      }
      const mapped: Record<string, Record<string, string>> = {};
      for (const [key, messages] of Object.entries(result.errors ?? {})) {
        const match = key.match(/^fields\.(\d+)\.(\w+)/);
        const row = match ? rows[Number(match[1])] : undefined;
        if (row && match) mapped[row.uid] = { ...mapped[row.uid], [match[2]!]: messages[0]! };
      }
      setRowErrors(mapped);
      setListError(Object.keys(mapped).length ? "Some questions need attention." : (result.message ?? "Couldn't save the form."));
    });
  }

  // The step each section heading starts, as applicants will see it.
  const stepOf = rows.reduce<number[]>((steps, row, index) => {
    const previous = steps[index - 1] ?? 0;
    steps.push(row.type === "section" || index === 0 ? previous + 1 : previous);
    return steps;
  }, []);

  return (
    <Card>
      <CardHeader
        title="Application form"
        description="The questions applicants answer. Add a section heading to start a new step."
        action={<SaveBar dirty={dirty} saving={saving} onSave={save} />}
      />
      <div className="space-y-3 p-4 sm:p-5">
        {submittedCount > 0 && (
          <Alert tone="info" icon={AlertCircle}>
            {submittedCount} application{submittedCount === 1 ? " has" : "s have"} been submitted. They keep the questions they answered; changes here apply to new and unfinished applications.
          </Alert>
        )}
        {listError && (
          <Alert tone="danger" icon={AlertCircle}>
            {listError}
          </Alert>
        )}
        {rows.length === 0 && (
          <EmptyState icon={ListFilter} title="No questions yet" description="Start with a section heading such as “About you”, then add your questions." className="py-10" />
        )}

        <ol className="space-y-3">
          {rows.map((row, index) => {
            const type = TYPES.find((option) => option.name === row.type) ?? TYPES[1]!;
            const errors = rowErrors[row.uid] ?? {};
            const open = openUid === row.uid || Object.keys(errors).length > 0;
            const isSection = row.type === "section";

            return (
              <li key={row.uid} className={cn("rounded-xl border", isSection ? "bg-navy-50/60 dark:bg-navy-900/40" : "bg-surface", Object.keys(errors).length ? "border-danger" : "border-border", isSection && index > 0 && "mt-6")}>
                <div className="flex items-center gap-2 p-2.5 sm:gap-3 sm:p-3">
                  <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", isSection ? "bg-navy-950 text-white" : "bg-navy-50 text-foreground")}>
                    <type.icon className="size-4" />
                  </span>
                  <button type="button" onClick={() => setOpenUid(open ? null : row.uid)} className="min-w-0 flex-1 text-left" aria-expanded={open}>
                    <span className="flex items-center gap-2">
                      <span className={cn("truncate font-semibold", row.label ? "text-foreground" : "italic text-muted")}>
                        {row.label || (isSection ? "Untitled section" : "Untitled question")}
                      </span>
                      {isSection ? <Badge tone="navy">Step {stepOf[index]}</Badge> : row.is_required && <Badge tone="brand">Required</Badge>}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {type.label}
                      {row.max_words ? ` · up to ${row.max_words} words` : ""}
                    </span>
                  </button>
                  <RowActions
                    label={row.label || "question"}
                    first={index === 0}
                    last={index === rows.length - 1}
                    onUp={() => move(row.uid, -1)}
                    onDown={() => move(row.uid, 1)}
                    onRemove={() => change(rows.filter((other) => other.uid !== row.uid))}
                  />
                  <button
                    type="button"
                    onClick={() => setOpenUid(open ? null : row.uid)}
                    className="hidden size-8 items-center justify-center rounded-lg text-muted hover:bg-surface-muted sm:flex"
                    aria-label={open ? "Collapse" : "Edit"}
                  >
                    <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} />
                  </button>
                </div>

                {open && (
                  <div className="grid gap-4 border-t border-border p-4 sm:grid-cols-2">
                    <TextField
                      label={isSection ? "Section title" : "Question"}
                      name={`label-${row.uid}`}
                      value={row.label}
                      autoFocus={!row.label}
                      error={errors.label ? [errors.label] : undefined}
                      onChange={(event) => {
                        const label = event.target.value;
                        const taken = rows.filter((other) => other.uid !== row.uid).map((other) => other.key);
                        update(row.uid, row.keyTouched ? { label } : { label, key: keyFromLabel(label, taken) });
                      }}
                      placeholder={isSection ? "e.g. About you" : "e.g. Why do you want this scholarship?"}
                      className={isSection ? "sm:col-span-2" : undefined}
                    />
                    {!isSection && (
                      <SelectField
                        label="Answer type"
                        name={`type-${row.uid}`}
                        value={row.type}
                        error={errors.type ? [errors.type] : undefined}
                        onChange={(event) => {
                          const next = event.target.value as ScholarshipFieldType;
                          update(row.uid, {
                            type: next,
                            options: needsOptions(next) && row.options.length < 2 ? ["Option 1", "Option 2"] : row.options,
                            max_words: takesWordLimit(next) ? row.max_words : null,
                          });
                        }}
                      >
                        {TYPES.filter((option) => option.name !== "section").map((option) => (
                          <option key={option.name} value={option.name}>
                            {option.label}
                          </option>
                        ))}
                      </SelectField>
                    )}
                    {needsOptions(row.type) && (
                      <TextareaField
                        className="sm:col-span-2"
                        label="Options (one per line)"
                        name={`options-${row.uid}`}
                        rows={4}
                        value={row.options.join("\n")}
                        error={errors.options ? [errors.options] : undefined}
                        onChange={(event) => update(row.uid, { options: event.target.value.split("\n") })}
                      />
                    )}
                    {takesPlaceholder(row.type) && (
                      <TextField label="Placeholder (optional)" name={`placeholder-${row.uid}`} value={row.placeholder ?? ""} onChange={(event) => update(row.uid, { placeholder: event.target.value || null })} />
                    )}
                    {takesWordLimit(row.type) && (
                      <TextField
                        label="Word limit (optional)"
                        name={`words-${row.uid}`}
                        type="number"
                        min={1}
                        value={row.max_words ?? ""}
                        error={errors.max_words ? [errors.max_words] : undefined}
                        onChange={(event) => update(row.uid, { max_words: event.target.value ? Number(event.target.value) : null })}
                        hint="Applicants see a live word count."
                      />
                    )}
                    <TextField
                      label={isSection ? "Intro (optional)" : "Help text (optional)"}
                      name={`help-${row.uid}`}
                      value={row.help_text ?? ""}
                      onChange={(event) => update(row.uid, { help_text: event.target.value || null })}
                      className="sm:col-span-2"
                    />
                    {!isSection && (
                      <>
                        <TextField
                          label="Key"
                          name={`key-${row.uid}`}
                          value={row.key}
                          error={errors.key ? [errors.key] : undefined}
                          onChange={(event) => update(row.uid, { key: event.target.value.toLowerCase(), keyTouched: true })}
                          hint="Stores the answer and names the column in the export."
                          inputClassName="font-mono"
                        />
                        <div className="flex items-center sm:pt-6">
                          <SwitchField className="w-full" name={`required-${row.uid}`} label="Required" checked={row.is_required} onChange={(event) => update(row.uid, { is_required: event.target.checked })} />
                        </div>
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {picking ? (
          <div className="rounded-xl border border-dashed border-brand-500/50 bg-brand-50/40 p-3">
            <p className="mb-3 px-1 text-sm font-semibold text-foreground">What do you want to add?</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {TYPES.map((option) => (
                <button
                  key={option.name}
                  type="button"
                  onClick={() => add(option.name)}
                  className="flex items-center gap-2.5 rounded-lg border border-border bg-surface px-3 py-2.5 text-left text-sm font-medium text-foreground transition hover:border-brand-500"
                >
                  <option.icon className="size-4 shrink-0 text-brand-500" />
                  <span className="truncate">{option.label}</span>
                </button>
              ))}
            </div>
            <Button variant="ghost" size="sm" className="mt-2" onClick={() => setPicking(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button variant="outline" className="w-full border-dashed" onClick={() => setPicking(true)}>
            <Plus className="size-4" /> Add question or section
          </Button>
        )}
      </div>
    </Card>
  );
}
