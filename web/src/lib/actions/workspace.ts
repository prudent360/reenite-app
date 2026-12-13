"use server";

import { refresh, updateTag } from "next/cache";
import { api, apiUpload, toFormState } from "@/lib/api";
import { WORKSPACE_TAG } from "@/lib/booking";
import type { FormState, PackageFeature } from "@/lib/types";

/** Admin workspace collections, as named in the API. */
export type WorkspaceKind = "locations" | "space-types" | "spaces" | "addons" | "closures" | "cancellation-policies" | "pass-plans" | "membership-plans";

const labels: Record<WorkspaceKind, string> = {
  locations: "Location",
  "space-types": "Space type",
  spaces: "Space",
  addons: "Add-on",
  closures: "Closure",
  "cancellation-policies": "Cancellation policy",
  "pass-plans": "Pass",
  "membership-plans": "Membership",
};

/** Creates or updates one item. On success `id` is the saved item's id, so new pages can redirect to it. */
export async function saveWorkspaceItem(kind: WorkspaceKind, id: number | null, body: object): Promise<FormState & { id?: number }> {
  let saved: { data: { id: number } };
  try {
    saved = await api<{ data: { id: number } }>(id ? `/admin/workspace/${kind}/${id}` : `/admin/workspace/${kind}`, { method: id ? "PUT" : "POST", body });
  } catch (error) {
    return toFormState(error);
  }
  // Public booking pages read a cached copy of spaces and prices.
  updateTag(WORKSPACE_TAG);
  refresh();
  return { ok: true, message: `${labels[kind]} ${id ? "saved" : "created"}.`, id: saved.data.id };
}

export async function deleteWorkspaceItem(kind: WorkspaceKind, id: number): Promise<FormState> {
  try {
    await api(`/admin/workspace/${kind}/${id}`, { method: "DELETE" });
  } catch (error) {
    return toFormState(error);
  }
  // Public booking pages read a cached copy of spaces and prices.
  updateTag(WORKSPACE_TAG);
  refresh();
  return { ok: true, message: `${labels[kind]} deleted.` };
}

export async function uploadSpacePhoto(spaceId: number, formData: FormData): Promise<FormState> {
  const photo = formData.get("photo");
  if (!(photo instanceof File) || photo.size === 0) {
    return { ok: false, message: "Choose a photo to upload." };
  }
  const form = new FormData();
  form.set("photo", photo, photo.name);
  try {
    await apiUpload(`/admin/workspace/spaces/${spaceId}/photo`, form);
  } catch (error) {
    const state = toFormState(error);
    return { ...state, message: state.message ?? state.errors?.photo?.[0] ?? "Upload failed." };
  }
  // Public booking pages read a cached copy of spaces and prices.
  updateTag(WORKSPACE_TAG);
  refresh();
  return { ok: true, message: "Photo updated." };
}

export async function removeSpacePhoto(spaceId: number): Promise<FormState> {
  try {
    await api(`/admin/workspace/spaces/${spaceId}/photo`, { method: "DELETE" });
  } catch (error) {
    return toFormState(error);
  }
  // Public booking pages read a cached copy of spaces and prices.
  updateTag(WORKSPACE_TAG);
  refresh();
  return { ok: true, message: "Photo removed." };
}

/* ---------- Packages (e.g. the podcast studio) ---------- */

export type PackageDraft = {
  id: number | null;
  name: string;
  description: string | null;
  /** Kobo. */
  price: number;
  duration_minutes: number;
  is_active: boolean;
  features: Record<string, true | string>;
};

/** Saves the comparison rows and packages together; packages left out are removed. */
export async function saveSpacePackages(spaceId: number, input: { features: PackageFeature[]; packages: PackageDraft[] }): Promise<FormState> {
  try {
    await api(`/admin/workspace/spaces/${spaceId}/packages`, { method: "PUT", body: input });
  } catch (error) {
    return toFormState(error);
  }
  updateTag(WORKSPACE_TAG);
  refresh();
  return { ok: true, message: input.packages.length === 0 ? "Packages removed. The space is booked by its rates again." : "Packages saved." };
}

/* ---------- Games (the PS5) ---------- */

export type GameDraft = {
  id: number | null;
  name: string;
  description: string | null;
  /** Per hour, in kobo. */
  price: number;
  is_active: boolean;
};

/** Saves the games as a set; games left out are removed. */
export async function saveSpaceGames(spaceId: number, games: GameDraft[]): Promise<FormState> {
  try {
    await api(`/admin/workspace/spaces/${spaceId}/games`, { method: "PUT", body: { games } });
  } catch (error) {
    return toFormState(error);
  }
  updateTag(WORKSPACE_TAG);
  refresh();
  return { ok: true, message: games.length === 0 ? "Games removed. The space is booked by its rates again." : "Games saved." };
}

/* ---------- Seats (hot desks) ---------- */

/** Creates the seating plan's 22 seats (A01 to C06) in their zones, keeping any already set up. */
export async function setUpFloorPlanSeats(spaceId: number): Promise<FormState> {
  let message: string;
  try {
    ({ message } = await api<{ message: string }>(`/admin/workspace/spaces/${spaceId}/seats/floor-plan`, { method: "POST" }));
  } catch (error) {
    return toFormState(error);
  }
  updateTag(WORKSPACE_TAG);
  refresh();
  return { ok: true, message };
}

/** Adds a run of numbered seats, e.g. "Desk" × 10 gives Desk 1 to Desk 10 (or carries on from the last number). */
export async function addSpaceSeats(spaceId: number, input: { prefix: string; count: number; zone: string }): Promise<FormState> {
  try {
    await api(`/admin/workspace/spaces/${spaceId}/seats`, { method: "POST", body: { prefix: input.prefix, count: input.count, zone: input.zone || null } });
  } catch (error) {
    return toFormState(error);
  }
  updateTag(WORKSPACE_TAG);
  refresh();
  return { ok: true, message: input.count === 1 ? "Seat added." : `${input.count} seats added.` };
}

export async function updateSpaceSeat(spaceId: number, seatId: number, body: { label?: string; zone?: string | null; is_active?: boolean }): Promise<FormState> {
  try {
    await api(`/admin/workspace/spaces/${spaceId}/seats/${seatId}`, { method: "PATCH", body });
  } catch (error) {
    return toFormState(error);
  }
  updateTag(WORKSPACE_TAG);
  refresh();
  return { ok: true, message: "Seat saved." };
}

export async function deleteSpaceSeat(spaceId: number, seatId: number): Promise<FormState> {
  try {
    await api(`/admin/workspace/spaces/${spaceId}/seats/${seatId}`, { method: "DELETE" });
  } catch (error) {
    return toFormState(error);
  }
  updateTag(WORKSPACE_TAG);
  refresh();
  return { ok: true, message: "Seat deleted." };
}
