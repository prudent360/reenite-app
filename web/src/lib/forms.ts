import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { API_URL, RETRY_SOON } from "./api";
import type { FormPage } from "./types";

export const FORMS_TAG = "form-pages";

/**
 * A published form page with its questions, or null if there's no such page (or it's unpublished).
 * Cached, and refreshed at once when staff save the form (updateTag(FORMS_TAG)).
 */
export async function getFormPage(slug: string): Promise<FormPage | null> {
  "use cache";
  cacheTag(FORMS_TAG);

  try {
    const response = await fetch(`${API_URL}/api/v1/forms/${encodeURIComponent(slug)}`, { headers: { Accept: "application/json" } });
    if (response.status === 404) {
      cacheLife("minutes");
      return null;
    }
    if (!response.ok) throw new Error(`Form request failed with ${response.status}`);
    cacheLife("minutes");
    return ((await response.json()) as { data: FormPage }).data;
  } catch (error) {
    console.error(error);
    cacheLife(RETRY_SOON);
    return null;
  }
}

/** "2349161231304" from a wa.me link or a typed number. */
export function whatsappDigits(value: string): string {
  return value.replace(/\D/g, "");
}
