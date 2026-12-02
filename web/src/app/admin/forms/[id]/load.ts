import "server-only";
import { notFound } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import { requireStaff } from "@/lib/session";
import type { FormPage } from "@/lib/types";

/** The form for the admin pages, with its questions and response counts. 404 if it doesn't exist. */
export async function loadForm(id: string): Promise<FormPage> {
  await requireStaff("content.manage");
  try {
    const { data } = await api<{ data: FormPage }>(`/admin/forms/${encodeURIComponent(id)}`);
    return data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
