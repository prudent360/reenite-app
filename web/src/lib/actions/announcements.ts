"use server";

import { refresh, updateTag } from "next/cache";
import { api, toFormState } from "@/lib/api";
import { ANNOUNCEMENTS_TAG } from "@/lib/announcements";
import type { Announcement, FormState } from "@/lib/types";

export type AnnouncementInput = {
  title: string;
  body: string | null;
  style: Announcement["style"];
  tone: Announcement["tone"];
  placement: Announcement["placement"];
  link_url: string | null;
  link_text: string | null;
  is_active: boolean;
  starts_at: string | null;
  ends_at: string | null;
};

async function call(run: () => Promise<{ message: string }>): Promise<FormState> {
  try {
    const { message } = await run();
    // The website and dashboard show the change straight away.
    updateTag(ANNOUNCEMENTS_TAG);
    refresh();
    return { ok: true, message };
  } catch (error) {
    return toFormState(error);
  }
}

export async function saveAnnouncement(id: number | null, input: AnnouncementInput) {
  return call(() => api(id ? `/admin/settings/announcements/${id}` : "/admin/settings/announcements", { method: id ? "PUT" : "POST", body: input }));
}

export async function deleteAnnouncement(id: number) {
  return call(() => api(`/admin/settings/announcements/${id}`, { method: "DELETE" }));
}
