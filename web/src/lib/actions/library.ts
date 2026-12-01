"use server";

import { refresh, updateTag } from "next/cache";
import { api, apiUpload, toFormState } from "@/lib/api";
import { LIBRARY_TAG } from "@/lib/library";
import type { BookLoan, FormState, LibraryBook } from "@/lib/types";

type Result<T> = FormState & { data?: T };

/** Every change to books or loans moves the shelf's "available" counts. */
function changed() {
  updateTag(LIBRARY_TAG);
  refresh();
}

async function call<T>(run: () => Promise<{ data?: T; message?: string }>): Promise<Result<T>> {
  try {
    const { data, message } = await run();
    changed();
    return { ok: true, data, message };
  } catch (error) {
    return toFormState(error);
  }
}

/* ---------- Customers ---------- */

export async function requestBook(bookId: number) {
  return call<BookLoan>(() => api(`/library/books/${bookId}/request`, { method: "POST" }));
}

export async function cancelBookRequest(loanId: number) {
  return call<BookLoan>(() => api(`/library/loans/${loanId}/cancel`, { method: "POST" }));
}

/* ---------- Staff ---------- */

export type BookInput = { title: string; author: string; category: string; description: string | null; copies: number; is_active: boolean };

export async function saveBook(id: number | null, input: BookInput) {
  return call<LibraryBook>(() => api(id ? `/admin/library/books/${id}` : "/admin/library/books", { method: id ? "PUT" : "POST", body: input }));
}

export async function uploadBookCover(id: number, formData: FormData) {
  const cover = formData.get("cover");
  if (!(cover instanceof File) || cover.size === 0) return { ok: false, message: "Choose a photo of the cover." } as Result<LibraryBook>;
  const form = new FormData();
  form.set("cover", cover, cover.name);
  return call<LibraryBook>(() => apiUpload(`/admin/library/books/${id}/cover`, form));
}

export async function deleteBook(id: number) {
  return call<never>(() => api(`/admin/library/books/${id}`, { method: "DELETE" }));
}

export async function updateLoan(id: number, action: "collect" | "return" | "cancel") {
  return call<never>(() => api(`/admin/library/loans/${id}/${action}`, { method: "POST" }));
}
