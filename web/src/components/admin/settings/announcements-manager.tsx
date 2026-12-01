"use client";

import { useState, useTransition } from "react";
import { Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { deleteAnnouncement, saveAnnouncement, type AnnouncementInput } from "@/lib/actions/announcements";
import type { Announcement } from "@/lib/types";
import { Announcements } from "@/components/site/announcements";
import { Alert, Badge, Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { SelectField, SwitchField, TextareaField, TextField } from "@/components/ui/form";
import { cn, formatDateTime } from "@/lib/utils";

const blank: AnnouncementInput = { title: "", body: null, style: "banner", tone: "info", placement: "both", link_url: null, link_text: null, is_active: true, starts_at: null, ends_at: null };

const PLACEMENT = { site: "Website", dashboard: "Customer dashboard", both: "Website and dashboard" } as const;
const STATUS = { live: ["Showing now", "success"], scheduled: ["Scheduled", "info"], ended: ["Ended", "neutral"], off: ["Off", "neutral"] } as const;

/** ISO date-time to the value a datetime-local input wants, in this browser's time. */
function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

/** Write announcements, preview them, and switch them on and off. */
export function AnnouncementsManager({ announcements }: { announcements: Announcement[] }) {
  const [editing, setEditing] = useState<Announcement | "new" | null>(announcements.length === 0 ? "new" : null);
  const [busy, setBusy] = useState<number | null>(null);
  const [, startTransition] = useTransition();

  function toggle(item: Announcement) {
    setBusy(item.id);
    startTransition(async () => {
      const result = await saveAnnouncement(item.id, {
        title: item.title,
        body: item.body,
        style: item.style,
        tone: item.tone,
        placement: item.placement,
        link_url: item.link_url,
        link_text: item.link_text,
        is_active: !item.is_active,
        starts_at: item.starts_at ?? null,
        ends_at: item.ends_at ?? null,
      });
      setBusy(null);
      if (result.ok) toast.success(item.is_active ? "Announcement switched off." : "Announcement switched on.");
      else toast.error(result.message ?? "Couldn't save.");
    });
  }

  function remove(item: Announcement) {
    if (!window.confirm(`Delete "${item.title}"?`)) return;
    setBusy(item.id);
    startTransition(async () => {
      const result = await deleteAnnouncement(item.id);
      setBusy(null);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "Couldn't delete.");
    });
  }

  return (
    <div className="max-w-4xl space-y-6">
      <Alert tone="info" icon={Megaphone} title="Banner or pop-up?">
        Use a <strong>banner</strong> for most news: it sits across the top of the page and people can close it. Keep <strong>pop-ups</strong> for important, short-lived notices (a closure, a
        price change), because they interrupt people mid-booking. Each person sees a pop-up once; editing an announcement shows it again.
      </Alert>

      {editing ? (
        <AnnouncementEditor item={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      ) : (
        <div className="flex justify-end">
          <Button onClick={() => setEditing("new")}>
            <Plus className="size-4" /> New announcement
          </Button>
        </div>
      )}

      <Card>
        <CardHeader title="Announcements" description="Several can show at once; pop-ups show one at a time." />
        {announcements.length === 0 ? (
          <p className="p-5 text-sm text-muted sm:p-6">No announcements yet.</p>
        ) : (
          <ul className="divide-y divide-border">
            {announcements.map((item) => {
              const [label, tone] = STATUS[item.status ?? "off"];
              return (
                <li key={item.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-semibold text-foreground">
                      {item.title}
                      <Badge tone={tone}>{label}</Badge>
                      <Badge>{item.style === "popup" ? "Pop-up" : "Banner"}</Badge>
                    </p>
                    <p className="mt-0.5 text-sm text-muted">
                      {PLACEMENT[item.placement]}
                      {item.starts_at && ` · from ${formatDateTime(item.starts_at)}`}
                      {item.ends_at && ` · until ${formatDateTime(item.ends_at)}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <SwitchField label="" aria-label={item.is_active ? "Switch off" : "Switch on"} checked={item.is_active ?? false} disabled={busy === item.id} onChange={() => toggle(item)} />
                    <Button size="icon" variant="ghost" aria-label={`Edit ${item.title}`} onClick={() => setEditing(item)}>
                      <Pencil className="size-4" />
                    </Button>
                    <Button size="icon" variant="ghost" aria-label={`Delete ${item.title}`} onClick={() => remove(item)} disabled={busy === item.id}>
                      <Trash2 className="size-4 text-danger" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}

function AnnouncementEditor({ item, onClose }: { item: Announcement | null; onClose: () => void }) {
  const [form, setForm] = useState<AnnouncementInput>(
    item
      ? {
          title: item.title,
          body: item.body,
          style: item.style,
          tone: item.tone,
          placement: item.placement,
          link_url: item.link_url,
          link_text: item.link_text,
          is_active: item.is_active ?? true,
          starts_at: toLocalInput(item.starts_at),
          ends_at: toLocalInput(item.ends_at),
        }
      : blank,
  );
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, startSaving] = useTransition();
  const set = <K extends keyof AnnouncementInput>(key: K, value: AnnouncementInput[K]) => setForm((current) => ({ ...current, [key]: value }));

  function save() {
    startSaving(async () => {
      const result = await saveAnnouncement(item?.id ?? null, {
        ...form,
        title: form.title.trim(),
        body: form.body?.trim() || null,
        link_url: form.link_url?.trim() || null,
        link_text: form.link_text?.trim() || null,
        // The inputs are in this browser's time; the API stores an exact moment.
        starts_at: form.starts_at ? new Date(form.starts_at).toISOString() : null,
        ends_at: form.ends_at ? new Date(form.ends_at).toISOString() : null,
      });
      setErrors(result.errors ?? {});
      if (result.ok) {
        toast.success(result.message);
        onClose();
      } else if (result.message) {
        toast.error(result.message);
      }
    });
  }

  const preview: Announcement = { id: 0, version: "preview", title: form.title || "Your title", body: form.body, style: "banner", tone: form.tone, placement: form.placement, link_url: form.link_url, link_text: form.link_text };

  return (
    <Card>
      <CardHeader title={item ? "Edit announcement" : "New announcement"} />
      <div className="space-y-4 p-5 sm:p-6">
        <TextField label="Title" name="title" value={form.title} maxLength={120} onChange={(event) => set("title", event.target.value)} error={errors.title} placeholder="We're closed on Friday" required />
        <TextareaField label="Message (optional)" name="body" rows={2} maxLength={1000} value={form.body ?? ""} onChange={(event) => set("body", event.target.value)} error={errors.body} placeholder="The workspace reopens on Monday at 9am." />

        <div className="grid gap-4 sm:grid-cols-3">
          <SelectField label="Show as" name="style" value={form.style} onChange={(event) => set("style", event.target.value as AnnouncementInput["style"])}>
            <option value="banner">Banner (recommended)</option>
            <option value="popup">Pop-up, shown once</option>
          </SelectField>
          <SelectField label="Where" name="placement" value={form.placement} onChange={(event) => set("placement", event.target.value as AnnouncementInput["placement"])}>
            <option value="both">Website and dashboard</option>
            <option value="site">Website only</option>
            <option value="dashboard">Customer dashboard only</option>
          </SelectField>
          <SelectField label="Colour" name="tone" value={form.tone} onChange={(event) => set("tone", event.target.value as AnnouncementInput["tone"])}>
            <option value="info">News (navy)</option>
            <option value="success">Good news (green)</option>
            <option value="warning">Heads up (amber)</option>
            <option value="danger">Urgent (red)</option>
          </SelectField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Button link (optional)" name="link_url" value={form.link_url ?? ""} onChange={(event) => set("link_url", event.target.value)} error={errors.link_url} placeholder="/workspace or https://..." />
          <TextField label="Button text" name="link_text" maxLength={40} value={form.link_text ?? ""} onChange={(event) => set("link_text", event.target.value)} error={errors.link_text} placeholder="Book a desk" />
          <TextField label="Start showing (optional)" name="starts_at" type="datetime-local" value={form.starts_at ?? ""} onChange={(event) => set("starts_at", event.target.value)} error={errors.starts_at} hint="Empty: straight away." />
          <TextField label="Stop showing (optional)" name="ends_at" type="datetime-local" value={form.ends_at ?? ""} onChange={(event) => set("ends_at", event.target.value)} error={errors.ends_at} hint="Empty: until you switch it off." />
        </div>

        <SwitchField label="Switched on" description="Off keeps it saved without showing it." checked={form.is_active} onChange={(event) => set("is_active", event.target.checked)} />

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Preview{form.style === "popup" ? " (as a banner; it opens as a pop-up for customers)" : ""}</p>
          <div className={cn("overflow-hidden rounded-xl border border-border")}>
            <PreviewBanner item={preview} />
          </div>
        </div>

        <div className="flex gap-2">
          <Button onClick={save} disabled={saving || !form.title.trim()}>
            {saving ? <DotLoader className="text-current" label="Saving" /> : "Save announcement"}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
        </div>
      </div>
    </Card>
  );
}

/** The real banner, so the preview matches what customers see. Closing it here does nothing lasting. */
function PreviewBanner({ item }: { item: Announcement }) {
  return <Announcements items={[item]} />;
}
