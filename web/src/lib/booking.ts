import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { API_URL, RETRY_SOON } from "./api";
import { usesFloorPlan } from "./floor-plan-layout";
import type { BookingSettings, WorkspaceCatalogue, WorkspaceTour } from "./types";

export const BOOKING_SETTINGS_TAG = "booking-settings";
export const WORKSPACE_TAG = "workspace";

// If the API can't be reached, book here: book.reenite.com now redirects to this site, so sending people there would loop.
const fallback: BookingSettings = { destination: "internal", external_url: "https://book.reenite.com" };

/**
 * Where "Book a space" goes: this site (`/book`) or the separate booking site. Cached and
 * refreshed when an admin flips the switch (updateTag(BOOKING_SETTINGS_TAG)).
 */
export async function getBookingSettings(): Promise<BookingSettings> {
  "use cache";
  cacheTag(BOOKING_SETTINGS_TAG);

  try {
    const response = await fetch(`${API_URL}/api/v1/workspace/booking-settings`, { headers: { Accept: "application/json" } });
    if (!response.ok) {
      throw new Error(`Booking settings request failed with ${response.status}`);
    }
    cacheLife("hours");
    return (await response.json()) as BookingSettings;
  } catch (error) {
    console.error(error);
    cacheLife(RETRY_SOON);
    return fallback;
  }
}

/** The link every "Book a space" button uses. */
export function bookingHref(settings: BookingSettings, path = ""): string {
  return settings.destination === "internal" ? `/book${path}` : `${settings.external_url}${path === "" ? "" : "/book"}`;
}

/** Bookable locations and spaces with their prices, plus passes and memberships on sale. */
export async function getWorkspaceCatalogue(): Promise<WorkspaceCatalogue | null> {
  "use cache";
  cacheTag(WORKSPACE_TAG);

  try {
    const response = await fetch(`${API_URL}/api/v1/workspace`, { headers: { Accept: "application/json" } });
    if (!response.ok) {
      throw new Error(`Workspace request failed with ${response.status}`);
    }
    cacheLife("minutes");
    return (await response.json()) as WorkspaceCatalogue;
  } catch (error) {
    console.error(error);
    cacheLife(RETRY_SOON);
    return null;
  }
}

/**
 * A space's tour (its video, and for hot desks the seats free right now), or without a slug the one
 * featured on the homepage. Null when there's nothing to show. Cached for a few minutes, so seat
 * colours are close to live, and refreshed at once when staff save a space.
 */
export async function getWorkspaceTour(slug?: string): Promise<WorkspaceTour | null> {
  "use cache";
  cacheTag(WORKSPACE_TAG);

  try {
    const query = slug ? `?${new URLSearchParams({ space: slug })}` : "";
    const response = await fetch(`${API_URL}/api/v1/workspace/tour${query}`, { headers: { Accept: "application/json" } });
    if (!response.ok) {
      throw new Error(`Workspace tour request failed with ${response.status}`);
    }
    cacheLife("minutes");
    const tour = ((await response.json()) as { data: WorkspaceTour | null }).data;
    return tour && (tour.video || usesFloorPlan(tour.seats) || tour.space.layout === "private_office") ? tour : null;
  } catch (error) {
    console.error(error);
    cacheLife(RETRY_SOON);
    return null;
  }
}
