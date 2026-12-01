"use client";

import { useRef, useState, useTransition } from "react";
import { BookOpen, ImageUp, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { deleteBook, saveBook, uploadBookCover, type BookInput } from "@/lib/actions/library";
import type { LibraryBook } from "@/lib/types";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { SelectField, SwitchField, TextareaField, TextField } from "@/components/ui/form";

const CATEGORIES = [
  ["productivity", "Productivity"],
  ["business", "Business"],
  ["tech", "Tech"],
  ["personal-growth", "Personal growth"],
  ["other", "Other"],
] as const;

const blank: BookInput = { title: "", author: "", category: "business", description: null, copies: 1, is_active: true };

/** Workspace managers: add, edit and remove books, and upload covers. */
export function BooksAdmin({ books }: { books: LibraryBook[] }) {
  const [editing, setEditing] = useState<LibraryBook | "new" | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {books.length} {books.length === 1 ? "title" : "titles"}, {books.reduce((sum, book) => sum + book.copies, 0)} copies
        </p>
        <Button onClick={() => setEditing("new")}>
          <Plus className="size-4" /> Add a book
        </Button>
      </div>

      {editing && <BookEditor book={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}

      {books.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted">No books yet. Add your first one.</Card>
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {books.map((book) => (
              <BookRow key={book.id} book={book} onEdit={() => setEditing(book)} />
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function BookRow({ book, onEdit }: { book: LibraryBook; onEdit: () => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();

  function upload(event: React.ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    if (!chosen) return;
    const form = new FormData();
    form.set("cover", chosen);
    startTransition(async () => {
      const result = await uploadBookCover(book.id, form);
      if (result.ok) toast.success(result.message);
      else toast.error(result.errors?.cover?.[0] ?? result.message ?? "Couldn't upload the cover.");
    });
    event.target.value = "";
  }

  function remove() {
    if (!window.confirm(`Remove ${book.title}?`)) return;
    startTransition(async () => {
      const result = await deleteBook(book.id);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "Couldn't remove it.");
    });
  }

  return (
    <li className="flex items-center gap-4 px-5 py-3 sm:px-6">
      <div className="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded bg-surface-muted">
        {/* eslint-disable-next-line @next/next/no-img-element -- covers come from the API's storage */}
        {book.cover_url ? <img src={book.cover_url} alt="" className="size-full object-cover" /> : <BookOpen className="size-5 text-muted" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold text-foreground">{book.title}</p>
        <p className="truncate text-sm text-muted">
          {book.author} · {book.category_label} · {book.available} of {book.copies} on the shelf
        </p>
      </div>
      {book.is_active === false && <Badge>Hidden</Badge>}
      <div className="flex shrink-0 gap-1">
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={upload} />
        {pending ? (
          <DotLoader label="Saving" />
        ) : (
          <>
            <Button size="icon" variant="ghost" aria-label={`Upload a cover for ${book.title}`} onClick={() => file.current?.click()}>
              <ImageUp className="size-4" />
            </Button>
            <Button size="icon" variant="ghost" aria-label={`Edit ${book.title}`} onClick={onEdit}>
              <Pencil className="size-4" />
            </Button>
            <Button size="icon" variant="ghost" aria-label={`Remove ${book.title}`} onClick={remove}>
              <Trash2 className="size-4 text-danger" />
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

function BookEditor({ book, onClose }: { book: LibraryBook | null; onClose: () => void }) {
  const [form, setForm] = useState<BookInput>(
    book ? { title: book.title, author: book.author, category: book.category, description: book.description, copies: book.copies, is_active: book.is_active ?? true } : blank,
  );
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, startTransition] = useTransition();

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveBook(book?.id ?? null, { ...form, description: form.description?.trim() || null });
      setErrors(result.errors ?? {});
      if (result.ok) {
        toast.success(result.message);
        onClose();
      } else if (result.message) {
        toast.error(result.message);
      }
    });
  }

  return (
    <Card>
      <form onSubmit={save} className="space-y-4 p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-foreground">{book ? `Edit ${book.title}` : "Add a book"}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-surface-muted" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Title" name="title" value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} error={errors.title} required />
          <TextField label="Author" name="author" value={form.author} onChange={(event) => setForm({ ...form, author: event.target.value })} error={errors.author} required />
          <SelectField label="Topic" name="category" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
            {CATEGORIES.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </SelectField>
          <TextField label="Copies" name="copies" type="number" min={1} max={100} value={String(form.copies)} onChange={(event) => setForm({ ...form, copies: Number(event.target.value) || 1 })} error={errors.copies} />
        </div>
        <TextareaField label="Short description (optional)" name="description" rows={3} value={form.description ?? ""} onChange={(event) => setForm({ ...form, description: event.target.value })} error={errors.description} />
        <SwitchField label="Show in the library" description="Hidden books can't be requested." checked={form.is_active} onChange={(event) => setForm({ ...form, is_active: event.target.checked })} />
        <p className="text-[13px] text-muted">{book ? "" : "Save first, then use the image button on the book to add its cover."}</p>
        <div className="flex gap-2">
          <Button type="submit" disabled={pending}>
            {pending ? <DotLoader className="text-current" label="Saving" /> : book ? "Save book" : "Add book"}
          </Button>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
