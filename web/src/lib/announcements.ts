import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { API_URL } from "./api";
import type { Announcement } from "./types";

export const ANNOUNCEMENTS_TAG = "announcements";

/**
 * Announcements showing now on the public website or the customer dashboard. Cached for a few
 * minutes (so scheduled ones start and stop on their own) and refreshed at once when staff edit one.
 * Never fails the page: if the API can't be reached, there are simply no announcements.
 */
export async function getAnnouncements(where: "site" | "dashboard"): Promise<Announcement[]> {
  "use cache";
  cacheTag(ANNOUNCEMENTS_TAG);
  cacheLife("minutes");

  try {
    const response = await fetch(`${API_URL}/api/v1/announcements?where=${where}`, { headers: { Accept: "application/json" } });
    if (!response.ok) return [];
    return ((await response.json()) as { data: Announcement[] }).data;
  } catch {
    return [];
  }
}
