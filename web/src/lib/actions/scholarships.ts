"use server";

import { refresh, updateTag } from "next/cache";
import { api, apiUpload, toFormState } from "@/lib/api";
import { SCHOLARSHIPS_TAG } from "@/lib/scholarships";
import type { FormState, ScholarshipApplication, ScholarshipField, ScholarshipProgramme, ScholarshipStatus } from "@/lib/types";

type Result<T> = FormState & { data?: T };

async function call<T>(run: () => Promise<{ data?: T; message?: string }>, { publicPages = false } = {}): Promise<Result<T>> {
  try {
    const { data, message } = await run();
    if (publicPages) updateTag(SCHOLARSHIPS_TAG);
    refresh();
    return { ok: true, data, message };
  } catch (error) {
    return toFormState(error);
  }
}

/* ---------- Applicants ---------- */

type ApplicationInput = { answers: Record<string, unknown>; track: string | null };

export async function saveApplication(slug: string, input: ApplicationInput) {
  try {
    const { data } = await api<{ data: ScholarshipApplication }>(`/my-scholarships/${encodeURIComponent(slug)}`, { method: "PUT", body: input });
    return { ok: true, data, message: "Saved." } as Result<ScholarshipApplication>;
  } catch (error) {
    return toFormState(error) as Result<ScholarshipApplication>;
  }
}

export async function submitApplication(slug: string, input: ApplicationInput) {
  return call<ScholarshipApplication>(() => api(`/my-scholarships/${encodeURIComponent(slug)}/submit`, { method: "POST", body: input }));
}

export async function uploadApplicationFile(slug: string, formData: FormData) {
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a file to upload." } as Result<ScholarshipApplication>;
  const form = new FormData();
  form.set("file", file, file.name);
  form.set("field_key", String(formData.get("field_key") ?? ""));
  try {
    const { data } = await apiUpload<{ data: ScholarshipApplication }>(`/my-scholarships/${encodeURIComponent(slug)}/files`, form);
    return { ok: true, data, message: "Uploaded." } as Result<ScholarshipApplication>;
  } catch (error) {
    return toFormState(error) as Result<ScholarshipApplication>;
  }
}

export async function removeApplicationFile(slug: string, fileId: number) {
  try {
    const { data } = await api<{ data: ScholarshipApplication }>(`/my-scholarships/${encodeURIComponent(slug)}/files/${fileId}`, { method: "DELETE" });
    return { ok: true, data } as Result<ScholarshipApplication>;
  } catch (error) {
    return toFormState(error) as Result<ScholarshipApplication>;
  }
}

/* ---------- Staff ---------- */

export type ProgrammeInput = {
  title: string;
  slug: string | null;
  summary: string | null;
  description: string | null;
  benefits: string[];
  eligibility: string[];
  faqs: { question: string; answer: string }[];
  tracks: string[];
  places: number | null;
  opens_at: string | null;
  closes_at: string | null;
  starts_on: string | null;
  is_published: boolean;
};

export async function saveProgramme(id: number | null, input: ProgrammeInput) {
  return call<ScholarshipProgramme>(
    () => api(id ? `/admin/scholarships/${id}` : "/admin/scholarships", { method: id ? "PUT" : "POST", body: input }).then((response) => ({ ...(response as object), message: id ? "Scholarship saved." : "Scholarship created." })),
    { publicPages: true },
  );
}

export async function deleteProgramme(id: number) {
  return call<never>(() => api(`/admin/scholarships/${id}`, { method: "DELETE" }).then(() => ({ message: "Scholarship deleted." })), { publicPages: true });
}

export async function uploadProgrammeCover(id: number, formData: FormData) {
  const cover = formData.get("cover");
  if (!(cover instanceof File) || cover.size === 0) return { ok: false, message: "Choose an image." } as Result<ScholarshipProgramme>;
  const form = new FormData();
  form.set("cover", cover, cover.name);
  return call<ScholarshipProgramme>(() => apiUpload(`/admin/scholarships/${id}/cover`, form), { publicPages: true });
}

export async function removeProgrammeCover(id: number) {
  return call<ScholarshipProgramme>(() => api(`/admin/scholarships/${id}/cover`, { method: "DELETE" }), { publicPages: true });
}

export async function saveScholarshipFields(id: number, fields: ScholarshipField[]) {
  return call<ScholarshipProgramme>(() => api(`/admin/scholarships/${id}/fields`, { method: "PUT", body: { fields } }), { publicPages: true });
}

export async function changeApplicationStatus(applicationId: number, input: { status: ScholarshipStatus; message: string | null; notify: boolean }) {
  return call<ScholarshipApplication>(() => api(`/admin/scholarships/applications/${applicationId}/status`, { method: "PUT", body: input }));
}

export async function bulkApplicationStatus(programmeId: number, input: { ids: number[]; status: ScholarshipStatus; message: string | null; notify: boolean }) {
  return call<never>(() => api(`/admin/scholarships/${programmeId}/applications/status`, { method: "POST", body: input }));
}

export async function addApplicationNote(applicationId: number, body: string) {
  return call<ScholarshipApplication>(() => api(`/admin/scholarships/applications/${applicationId}/notes`, { method: "POST", body: { body } }));
}
