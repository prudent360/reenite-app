"use server";

import { refresh } from "next/cache";
import { api, toFormState } from "@/lib/api";
import type { FormState, Visitor } from "@/lib/types";

type Result<T> = FormState & { data?: T };

export type VisitorInput = { name: string; phone: string; purpose: string; visit_date: string; location_id: number | null };

/* ---------- Members ---------- */

export async function registerVisitor(input: VisitorInput): Promise<Result<Visitor>> {
  try {
    const { data } = await api<{ data: Visitor }>("/visitors", {
      method: "POST",
      body: { ...input, phone: input.phone.trim() || null, purpose: input.purpose.trim() || null },
    });
    refresh();
    return { ok: true, data, message: `${data.name} is on the list. Share their pass so they can show it at reception.` };
  } catch (error) {
    return toFormState(error);
  }
}

export async function cancelVisitor(id: number): Promise<FormState> {
  try {
    await api(`/visitors/${id}/cancel`, { method: "POST" });
  } catch (error) {
    return toFormState(error);
  }
  refresh();
  return { ok: true, message: "Visit cancelled." };
}

/* ---------- Front desk ---------- */

export async function signInVisitor(id: number): Promise<Result<Visitor>> {
  try {
    const { data } = await api<{ data: Visitor }>(`/admin/visitors/${id}/sign-in`, { method: "POST" });
    refresh();
    return { ok: true, data, message: `${data.name} is signed in. ${data.host?.name ?? "Their host"} has been told.` };
  } catch (error) {
    return toFormState(error);
  }
}

export async function signOutVisitor(id: number): Promise<Result<Visitor>> {
  try {
    const { data } = await api<{ data: Visitor }>(`/admin/visitors/${id}/sign-out`, { method: "POST" });
    refresh();
    return { ok: true, data, message: `${data.name} is signed out.` };
  } catch (error) {
    return toFormState(error);
  }
}

/** A guest who turned up unannounced: added for the member and signed in at once. */
export async function signInWalkInVisitor(input: { host_id: number; name: string; phone: string; purpose: string }): Promise<Result<Visitor>> {
  try {
    const { data } = await api<{ data: Visitor }>("/admin/visitors", {
      method: "POST",
      body: { ...input, phone: input.phone.trim() || null, purpose: input.purpose.trim() || null },
    });
    refresh();
    return { ok: true, data, message: `${data.name} is signed in. ${data.host?.name ?? "Their host"} has been told.` };
  } catch (error) {
    return toFormState(error);
  }
}

export type VisitorHost = { id: number; name: string; email: string; phone: string | null };

/** Members to sign a walk-in guest in for. */
export async function findVisitorHosts(search: string): Promise<VisitorHost[]> {
  try {
    const { data } = await api<{ data: VisitorHost[] }>(`/admin/visitors/hosts?search=${encodeURIComponent(search)}`);
    return data;
  } catch {
    return [];
  }
}
