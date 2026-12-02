import "server-only";
import { notFound } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import { requireStaff } from "@/lib/session";
import type { ScholarshipProgramme } from "@/lib/types";

/** The programme for the admin pages, with its form and application counts. 404 if it doesn't exist. */
export async function loadProgramme(id: string): Promise<ScholarshipProgramme> {
  await requireStaff("scholarships.manage");
  try {
    const { data } = await api<{ data: ScholarshipProgramme }>(`/admin/scholarships/${encodeURIComponent(id)}`);
    return data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
}
