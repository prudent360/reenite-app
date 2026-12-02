import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { API_URL, RETRY_SOON } from "./api";
import type { ScholarshipProgramme } from "./types";

export const SCHOLARSHIPS_TAG = "scholarships";

async function fetchJson<T>(path: string): Promise<T | null> {
  const response = await fetch(`${API_URL}/api/v1${path}`, { headers: { Accept: "application/json" } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Scholarships request failed with ${response.status}`);
  return (await response.json()) as T;
}

/**
 * Published scholarships for the public pages. Cached, and refreshed at once when staff save a
 * programme (updateTag(SCHOLARSHIPS_TAG)). Empty if the API can't be reached.
 */
export async function getScholarships(): Promise<ScholarshipProgramme[]> {
  "use cache";
  cacheTag(SCHOLARSHIPS_TAG);

  try {
    const result = await fetchJson<{ data: ScholarshipProgramme[] }>("/scholarships");
    cacheLife("minutes");
    return result?.data ?? [];
  } catch (error) {
    console.error(error);
    cacheLife(RETRY_SOON);
    return [];
  }
}

/** One published scholarship with its form, or null if there's no such page. */
export async function getScholarship(slug: string): Promise<ScholarshipProgramme | null> {
  "use cache";
  cacheTag(SCHOLARSHIPS_TAG);

  try {
    const result = await fetchJson<{ data: ScholarshipProgramme }>(`/scholarships/${encodeURIComponent(slug)}`);
    cacheLife("minutes");
    return result?.data ?? null;
  } catch (error) {
    console.error(error);
    cacheLife(RETRY_SOON);
    return null;
  }
}
