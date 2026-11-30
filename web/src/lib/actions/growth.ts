"use server";

import { refresh } from "next/cache";
import { api, toFormState } from "@/lib/api";
import type { AdminReview, FormState, ReferralSettings, WaitlistEntry } from "@/lib/types";

type Result<T> = FormState & { data?: T };

/* ---------- Reviews ---------- */

export async function submitReview(input: { kind: "booking" | "order"; reference: string; rating: number; comment: string }): Promise<FormState> {
  try {
    const { message } = await api<{ message: string }>("/reviews", { method: "POST", body: { ...input, comment: input.comment.trim() || null } });
    refresh();
    return { ok: true, message };
  } catch (error) {
    return toFormState(error);
  }
}

export async function updateReview(id: number, input: { is_published?: boolean; reply?: string | null }): Promise<Result<AdminReview>> {
  try {
    const { data, message } = await api<{ data: AdminReview; message: string }>(`/admin/reviews/${id}`, { method: "PUT", body: input });
    refresh();
    return { ok: true, data, message };
  } catch (error) {
    return toFormState(error);
  }
}

/* ---------- Waitlist ---------- */

export async function joinWaitlist(input: { space: string; date: string; start_time: string; end_time: string; seats: number }): Promise<Result<WaitlistEntry>> {
  try {
    const { data, message } = await api<{ data: WaitlistEntry; message: string }>("/waitlist", { method: "POST", body: input });
    return { ok: true, data, message };
  } catch (error) {
    return toFormState(error);
  }
}

export async function leaveWaitlist(id: number): Promise<FormState> {
  try {
    await api(`/waitlist/${id}`, { method: "DELETE" });
  } catch (error) {
    return toFormState(error);
  }
  refresh();
  return { ok: true, message: "You've left the waitlist." };
}

/* ---------- Referrals (admin) ---------- */

export async function saveReferralSettings(input: Omit<ReferralSettings, "stats">): Promise<Result<ReferralSettings>> {
  try {
    const { data, message } = await api<{ data: ReferralSettings; message: string }>("/admin/settings/referrals", { method: "PUT", body: input });
    refresh();
    return { ok: true, data, message };
  } catch (error) {
    return toFormState(error);
  }
}
