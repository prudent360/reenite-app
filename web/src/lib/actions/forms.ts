"use server";

import { refresh, updateTag } from "next/cache";
import { api, toFormState } from "@/lib/api";
import { FORMS_TAG } from "@/lib/forms";
import type { FormPage, FormPageField, FormState } from "@/lib/types";

type Result<T> = FormState & { data?: T };

/** Staff changes: the public page is refreshed straight away. */
async function call<T>(run: () => Promise<{ data?: T; message?: string }>): Promise<Result<T>> {
  try {
    const { data, message } = await run();
    updateTag(FORMS_TAG);
    refresh();
    return { ok: true, data, message };
  } catch (error) {
    return toFormState(error);
  }
}

/* ---------- People filling in a form ---------- */

export type FormResponseInput = { name: string; phone: string; email: string | null; answers: Record<string, unknown>; website: string };

export async function submitFormResponse(slug: string, input: FormResponseInput): Promise<Result<{ reference: string; summary: string }>> {
  try {
    const { data, message } = await api<{ data: { reference: string; summary: string }; message: string }>(`/forms/${encodeURIComponent(slug)}/responses`, {
      method: "POST",
      body: input,
      anonymous: true,
    });
    return { ok: true, data, message };
  } catch (error) {
    return toFormState(error);
  }
}

/* ---------- Staff ---------- */

export type FormPageInput = {
  title: string;
  slug: string | null;
  eyebrow: string | null;
  intro: string | null;
  success_message: string | null;
  whatsapp_number: string | null;
  is_published: boolean;
};

export async function saveFormPage(id: number | null, input: FormPageInput) {
  return call<FormPage>(() =>
    api<{ data: FormPage }>(id ? `/admin/forms/${id}` : "/admin/forms", { method: id ? "PUT" : "POST", body: input }).then((response) => ({
      ...response,
      message: id ? "Form saved." : "Form created.",
    })),
  );
}

export async function deleteFormPage(id: number) {
  return call<never>(() => api(`/admin/forms/${id}`, { method: "DELETE" }).then(() => ({ message: "Form deleted." })));
}

export async function saveFormFields(id: number, fields: FormPageField[]) {
  return call<FormPage>(() => api(`/admin/forms/${id}/fields`, { method: "PUT", body: { fields } }));
}

export async function deleteFormResponse(formId: number, responseId: number) {
  return call<never>(() => api(`/admin/forms/${formId}/responses/${responseId}`, { method: "DELETE" }).then(() => ({ message: "Response deleted." })));
}
