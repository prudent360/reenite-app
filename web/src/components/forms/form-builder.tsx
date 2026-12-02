"use client";

import { useEffect, useState, useTransition } from "react";
import {
  AlertCircle,
  AlignLeft,
  AtSign,
  Calendar,
  CalendarRange,
  CheckSquare,
  ChevronDown,
  CircleDot,
  Clock,
  Hash,
  Heading,
  ListFilter,
  Phone,
  Plus,
  Type,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { RowActions, SaveBar } from "@/components/admin/catalogue/form-builder";
import { Alert, Badge, Card, CardHeader, EmptyState } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SelectField, SwitchField, TextField, TextareaField } from "@/components/ui/form";
import { saveFormFields } from "@/lib/actions/forms";
import type { FormFieldType, FormPageField } from "@/lib/types";
import { cn } from "@/lib/utils";

const TYPES: { name: FormFieldType; label: string; icon: LucideIcon }[] = [
  { name: "section", label: "Section heading", icon: Heading },
  { name: "choice", label: "Pick one (chips)", icon: CircleDot },
  { name: "choices", label: "Pick any (chips)", icon: CheckSquare },
  { name: "text", label: "Short text", icon: Type },
  { name: "textarea", label: "Long text", icon: AlignLeft },
  { name: "select", label: "Dropdown", icon: ListFilter },
  { name: "schedule", label: "Day-by-day schedule", icon: CalendarRange },
  { name: "date", label: "Date", icon: Calendar },
  { name: "time", label: "Time", icon: Clock },
  { name: "phone", label: "Phone", icon: Phone },
  { name: "email", label: "Email", icon: AtSign },
  { name: "number", label: "Number", icon: Hash },
];

const needsOptions = (type: FormFieldType) => type === "choice" || type === "choices" || type === "select";
const takesPlaceholder = (type: FormFieldType) => ["text", "textarea", "number", "email", "phone"].includes(type);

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

type Row = FormPageField & { uid: string; keyTouched: boolean };
let uidCounter = 0;
const nextUid = () => `q-${++uidCounter}`;
const toRows = (fields: FormPageField[]): Row[] => fields.map((field) => ({ ...field, uid: nextUid(), keyTouched: true }));

/**
 * Builds a form page's questions. Section headings group them into numbered cards on the page.
 * Responses already sent keep the questions they answered.
 */
export function FormBuilder({ formId, initial, responseCount }: { formId: number; initial: FormPageField[]; responseCount: number }) {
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

  function add(type: FormFieldType) {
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
        is_required: false,
        rows: type === "schedule" ? 4 : null,
        keyTouched: false,
      },
    ]);
    setOpenUid(uid);
    setPicking(false);
  }

  function save() {
    setListError(null);
    startSaving(async () => {
      const result = await saveFormFields(
        formId,
        rows.map(({ uid: _uid, keyTouched: _touched, ...field }) => ({ ...field, options: field.options.map((option) => option.trim()).filter(Boolean) })),
      );
      if (result.ok) {
        setRowErrors({});
        setDirty(false);
        // Fresh ids for new questions, so the next save updates rather than recreates them.
        if (result.data?.fields) setRows(toRows(result.data.fields));
        toast.success("Form saved.");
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

  // Numbers as people see them: sections 01, 02... and questions 1, 2, 3... across the form.
  const numberOf = (() => {
    let sections = 0;
    let questions = 0;
    return rows.map((row) => (row.type === "section" ? ++sections : ++questions));
  })();

  return (
    <Card>
      <CardHeader
        title="Questions"
        description="Add a section heading to start a new card on the page, then the questions under it."
        action={<SaveBar dirty={dirty} saving={saving} onSave={save} />}
      />
      <div className="space-y-3 p-4 sm:p-5">
        {responseCount > 0 && (
          <Alert tone="info" icon={AlertCircle}>
            {responseCount} response{responseCount === 1 ? " has" : "s have"} come in. They keep the questions they answered; changes here apply to new responses.
          </Alert>
        )}
        {listError && (
          <Alert tone="danger" icon={AlertCircle}>
            {listError}
          </Alert>
        )}
        {rows.length === 0 && (
          <EmptyState icon={ListFilter} title="No questions yet" description="Start with a section heading such as “Event basics”, then add your questions." className="py-10" />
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
                      {isSection ? <Badge tone="navy">{String(numberOf[index]).padStart(2, "0")}</Badge> : row.is_required && <Badge tone="brand">Required</Badge>}
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {isSection ? type.label : `Question ${numberOf[index]} · ${type.label}`}
                      {needsOptions(row.type) ? ` · ${row.options.filter((option) => option.trim()).length} options` : ""}
                      {row.type === "schedule" ? ` · ${row.rows ?? 4} days` : ""}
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
                      placeholder={isSection ? "e.g. Event basics" : "e.g. What type of event is this?"}
                      className={isSection ? "sm:col-span-2" : undefined}
                    />
                    {!isSection && (
                      <SelectField
                        label="Answer type"
                        name={`type-${row.uid}`}
                        value={row.type}
                        error={errors.type ? [errors.type] : undefined}
                        onChange={(event) => {
                          const next = event.target.value as FormFieldType;
                          update(row.uid, {
                            type: next,
                            options: needsOptions(next) && row.options.length < 2 ? ["Option 1", "Option 2"] : row.options,
                            rows: next === "schedule" ? (row.rows ?? 4) : null,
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
                    {row.type === "schedule" && (
                      <TextField
                        label="Number of days"
                        name={`rows-${row.uid}`}
                        type="number"
                        min={1}
                        max={14}
                        value={row.rows ?? ""}
                        error={errors.rows ? [errors.rows] : undefined}
                        onChange={(event) => update(row.uid, { rows: event.target.value ? Number(event.target.value) : null })}
                        hint="Each day asks for the date, start and end time, venue and main activity."
                      />
                    )}
                    <TextField
                      label={isSection ? "Description (optional)" : "Help text (optional)"}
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
                          hint="Stores the answer and names the column in the spreadsheet."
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
