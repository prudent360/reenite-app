"use client";

import { useState, useTransition } from "react";
import { Check, Minus, Package, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, EmptyState } from "@/components/ui/card";
import { DotLoader } from "@/components/ui/loader";
import { saveSpacePackages } from "@/lib/actions/workspace";
import type { PackageFeature, Space, SpacePackage } from "@/lib/types";
import { cn } from "@/lib/utils";
import { toKobo, toNaira } from "./form-controls";

type Cell = true | string | undefined;
type Draft = { key: string; id: number | null; name: string; description: string; price: string; duration_minutes: number; is_active: boolean; features: Record<string, Cell> };

const durations = [30, 45, 60, 90, 120, 150, 180, 240, 300, 360, 480];
const durationLabel = (minutes: number) => (minutes % 60 === 0 ? `${minutes / 60} hr${minutes === 60 ? "" : "s"}` : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} hr ${minutes % 60} min`);

let counter = 0;
const newKey = (prefix: string) => `${prefix}_${Date.now().toString(36)}${(++counter).toString(36)}`;

const toDraft = (item: SpacePackage): Draft => ({
  key: `package_${item.id}`,
  id: item.id,
  name: item.name,
  description: item.description ?? "",
  price: toNaira(item.price),
  duration_minutes: item.duration_minutes,
  is_active: item.is_active,
  features: { ...item.features },
});

const controlClasses = "h-9 w-full min-w-0 rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground focus:border-brand-500 focus:outline-none";

/**
 * Fixed-price sessions for a space, shown to customers as a comparison table (rows down the side,
 * packages across). With at least one active package the space is booked by package, not by its rates.
 */
export function PackageManager({ space }: { space: Space }) {
  const [rows, setRows] = useState<PackageFeature[]>(space.package_features ?? []);
  const [drafts, setDrafts] = useState<Draft[]>(() => (space.packages ?? []).map(toDraft));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, startSaving] = useTransition();

  const updateDraft = (key: string, patch: Partial<Draft>) => setDrafts((current) => current.map((draft) => (draft.key === key ? { ...draft, ...patch } : draft)));
  const setCell = (key: string, row: string, value: Cell) =>
    setDrafts((current) => current.map((draft) => (draft.key === key ? { ...draft, features: { ...draft.features, [row]: value } } : draft)));
  const error = (path: string) => errors[path]?.[0];

  function addPackage() {
    setDrafts((current) => [...current, { key: newKey("package"), id: null, name: "", description: "", price: "", duration_minutes: 60, is_active: true, features: {} }]);
  }

  function save() {
    setErrors({});
    startSaving(async () => {
      const result = await saveSpacePackages(space.id, {
        features: rows.map((row) => ({ key: row.key, label: row.label.trim() })),
        packages: drafts.map((draft) => ({
          id: draft.id,
          name: draft.name.trim(),
          description: draft.description.trim() || null,
          price: toKobo(draft.price),
          duration_minutes: draft.duration_minutes,
          is_active: draft.is_active,
          // Ticks and text only; dashes and blanks mean "not included".
          features: Object.fromEntries(Object.entries(draft.features).filter((entry): entry is [string, true | string] => entry[1] === true || (typeof entry[1] === "string" && entry[1].trim() !== ""))),
        })),
      });
      if (result.ok) toast.success(result.message);
      else {
        setErrors(result.errors ?? {});
        toast.error(Object.values(result.errors ?? {})[0]?.[0] ?? result.message ?? "We couldn't save the packages.");
      }
    });
  }

  const active = drafts.filter((draft) => draft.is_active).length;

  return (
    <Card>
      <CardHeader
        title="Packages"
        description={
          drafts.length === 0
            ? "Sell fixed sessions, e.g. a podcast studio's Studio, Basic, Standard and Premium. With packages, customers pick one instead of booking by the rates above."
            : `${active} of ${drafts.length} packages on sale. Customers pick a package and a start time; each package is one session of its set length. Shown on the website as a comparison table.`
        }
        action={
          <Button variant="outline" size="sm" onClick={addPackage} disabled={drafts.length >= 8}>
            <Plus className="size-4" /> Add package
          </Button>
        }
      />

      {drafts.length === 0 ? (
        <div className="p-5 sm:p-6">
          <EmptyState icon={Package} title="No packages" description="This space is booked by its rates." action={<Button onClick={addPackage}>Add a package</Button>} />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-border align-top">
                <th className="w-48 p-3 text-left font-semibold text-foreground sm:pl-6">Package</th>
                {drafts.map((draft, index) => (
                  <th key={draft.key} className="min-w-40 space-y-2 p-3 text-left font-normal">
                    <input
                      aria-label="Package name"
                      value={draft.name}
                      onChange={(event) => updateDraft(draft.key, { name: event.target.value })}
                      placeholder="Name, e.g. Basic"
                      maxLength={80}
                      aria-invalid={error(`packages.${index}.name`) ? true : undefined}
                      className={cn(controlClasses, "font-semibold aria-invalid:border-danger")}
                    />
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5 text-xs text-muted">
                        <input type="checkbox" checked={draft.is_active} onChange={(event) => updateDraft(draft.key, { is_active: event.target.checked })} className="size-4 accent-[#f05a28]" />
                        On sale
                      </label>
                      <button
                        type="button"
                        onClick={() => setDrafts((current) => current.filter((item) => item.key !== draft.key))}
                        className="ml-auto rounded-md p-1 text-muted hover:bg-surface-muted hover:text-danger"
                        aria-label={`Remove ${draft.name || "package"}`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    {error(`packages.${index}.name`) && <p className="text-xs text-danger">{error(`packages.${index}.name`)}</p>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-border bg-surface-muted/50">
                <th className="p-3 text-left font-medium text-foreground sm:pl-6">Price</th>
                {drafts.map((draft, index) => (
                  <td key={draft.key} className="p-3">
                    <div className="relative">
                      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted">₦</span>
                      <input
                        aria-label={`${draft.name || "Package"} price`}
                        inputMode="decimal"
                        value={draft.price}
                        onChange={(event) => updateDraft(draft.key, { price: event.target.value })}
                        placeholder="0"
                        aria-invalid={error(`packages.${index}.price`) ? true : undefined}
                        className={cn(controlClasses, "pl-6 tabular-nums aria-invalid:border-danger")}
                      />
                    </div>
                  </td>
                ))}
              </tr>
              <tr className="border-b border-border bg-surface-muted/50">
                <th className="p-3 text-left font-medium text-foreground sm:pl-6">Duration</th>
                {drafts.map((draft) => (
                  <td key={draft.key} className="p-3">
                    <select aria-label={`${draft.name || "Package"} duration`} value={draft.duration_minutes} onChange={(event) => updateDraft(draft.key, { duration_minutes: Number(event.target.value) })} className={controlClasses}>
                      {Array.from(new Set([...durations, draft.duration_minutes]))
                        .sort((a, b) => a - b)
                        .map((minutes) => (
                          <option key={minutes} value={minutes}>
                            {durationLabel(minutes)}
                          </option>
                        ))}
                    </select>
                  </td>
                ))}
              </tr>
              {rows.map((row, rowIndex) => (
                <tr key={row.key} className="border-b border-border">
                  <th className="p-3 text-left font-normal sm:pl-6">
                    <div className="flex items-center gap-1.5">
                      <input
                        aria-label="Row name"
                        value={row.label}
                        onChange={(event) => setRows((current) => current.map((item) => (item.key === row.key ? { ...item, label: event.target.value } : item)))}
                        placeholder="e.g. Microphones"
                        maxLength={80}
                        aria-invalid={error(`features.${rowIndex}.label`) ? true : undefined}
                        className={cn(controlClasses, "aria-invalid:border-danger")}
                      />
                      <button
                        type="button"
                        onClick={() => setRows((current) => current.filter((item) => item.key !== row.key))}
                        className="shrink-0 rounded-md p-1 text-muted hover:bg-surface-muted hover:text-danger"
                        aria-label={`Remove row ${row.label}`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </th>
                  {drafts.map((draft) => (
                    <td key={draft.key} className="p-3">
                      <CellEditor value={draft.features[row.key]} onChange={(value) => setCell(draft.key, row.key, value)} label={`${row.label || "Row"} for ${draft.name || "package"}`} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <Button variant="ghost" size="sm" onClick={() => setRows((current) => [...current, { key: newKey("row"), label: "" }])} disabled={rows.length >= 30}>
              <Plus className="size-4" /> Add row
            </Button>
            <p className="text-xs text-muted">Each cell: ✓ included, — not included, or short text such as &ldquo;5&rdquo;.</p>
          </div>
        </div>
      )}

      {(drafts.length > 0 || (space.packages ?? []).length > 0) && (
        <div className="flex justify-end border-t border-border p-5 sm:px-6">
          <Button onClick={save} disabled={saving}>
            {saving ? <DotLoader className="text-current" label="Saving packages" /> : "Save packages"}
          </Button>
        </div>
      )}
    </Card>
  );
}

/** One cell: a tick, a dash, or short text (e.g. "5" social media clips). */
function CellEditor({ value, onChange, label }: { value: Cell; onChange: (value: Cell) => void; label: string }) {
  const mode = value === true ? "yes" : typeof value === "string" ? "text" : "no";
  return (
    <div className="flex items-center gap-1.5">
      <div className="inline-flex shrink-0 rounded-lg border border-border p-0.5" role="radiogroup" aria-label={label}>
        <button type="button" role="radio" aria-checked={mode === "yes"} aria-label="Included" onClick={() => onChange(true)} className={cn("rounded-md p-1", mode === "yes" ? "bg-success-soft text-success" : "text-muted hover:text-foreground")}>
          <Check className="size-4" />
        </button>
        <button type="button" role="radio" aria-checked={mode === "no"} aria-label="Not included" onClick={() => onChange(undefined)} className={cn("rounded-md p-1", mode === "no" ? "bg-surface-muted text-foreground" : "text-muted hover:text-foreground")}>
          <Minus className="size-4" />
        </button>
        <button type="button" role="radio" aria-checked={mode === "text"} onClick={() => onChange(typeof value === "string" ? value : "")} className={cn("rounded-md px-1.5 text-xs font-semibold", mode === "text" ? "bg-info-soft text-info" : "text-muted hover:text-foreground")}>
          Aa
        </button>
      </div>
      {mode === "text" && (
        <input aria-label={`${label} text`} value={value as string} onChange={(event) => onChange(event.target.value)} maxLength={40} placeholder="e.g. 5" autoFocus className={controlClasses} />
      )}
    </div>
  );
}
