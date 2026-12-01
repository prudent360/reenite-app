"use server";

import { refresh } from "next/cache";
import { api, toFormState } from "@/lib/api";
import type { FormState } from "@/lib/types";

export async function reserveSeat(input: { seat_id: number; user_id: number | null; note: string; starts_on: string; ends_on: string }): Promise<FormState> {
  try {
    const { message } = await api<{ message: string }>("/admin/seat-holds", {
      method: "POST",
      body: { ...input, note: input.note.trim() || null, ends_on: input.ends_on || null },
    });
    refresh();
    return { ok: true, message };
  } catch (error) {
    return toFormState(error);
  }
}

export async function removeSeatHold(id: number): Promise<FormState> {
  try {
    const { message } = await api<{ message: string }>(`/admin/seat-holds/${id}`, { method: "DELETE" });
    refresh();
    return { ok: true, message };
  } catch (error) {
    return toFormState(error);
  }
}
