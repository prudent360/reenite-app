import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { API_URL, RETRY_SOON } from "./api";
import type { LibraryShelf } from "./types";

export const LIBRARY_TAG = "library";

/**
 * The library shelf, cached across requests and refreshed when staff edit books or a loan
 * changes (Server Actions call updateTag(LIBRARY_TAG)). Null if the API couldn't be reached.
 */
export async function getLibrary(): Promise<LibraryShelf | null> {
  "use cache";
  cacheTag(LIBRARY_TAG);

  try {
    const response = await fetch(`${API_URL}/api/v1/library`, { headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`Library request failed with ${response.status}`);
    cacheLife("minutes");
    return (await response.json()) as LibraryShelf;
  } catch (error) {
    console.error(error);
    cacheLife(RETRY_SOON);
    return null;
  }
}
