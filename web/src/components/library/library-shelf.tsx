"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { BookOpen, Search } from "lucide-react";
import { toast } from "sonner";
import { requestBook } from "@/lib/actions/library";
import type { LibraryBook } from "@/lib/types";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { cn } from "@/lib/utils";

/**
 * The shelf: search, filter by topic, and request a book. `canRequest` is false for visitors who
 * aren't signed in as a customer; they're asked to sign in instead.
 */
export function LibraryShelf({
  books,
  categories,
  canRequest,
  activeBookIds = [],
}: {
  books: LibraryBook[];
  categories: { key: string; label: string }[];
  canRequest: boolean;
  /** Books this customer already has requested or borrowed. */
  activeBookIds?: number[];
}) {
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<number | null>(null);
  const [, startTransition] = useTransition();

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return books.filter((book) => (!category || book.category === category) && (!needle || `${book.title} ${book.author}`.toLowerCase().includes(needle)));
  }, [books, category, query]);

  function request(book: LibraryBook) {
    setBusy(book.id);
    startTransition(async () => {
      const result = await requestBook(book.id);
      setBusy(null);
      if (result.ok) toast.success(result.message);
      else toast.error(result.message ?? "Couldn't request that book.");
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Topic">
          {[{ key: "", label: "All" }, ...categories].map((item) => (
            <button
              key={item.key}
              type="button"
              role="radio"
              aria-checked={category === item.key}
              onClick={() => setCategory(item.key)}
              className={cn(
                "rounded-full border px-4 py-1.5 text-sm font-medium transition",
                category === item.key ? "border-navy-900 bg-navy-900 text-white" : "border-border bg-surface text-foreground hover:border-brand-500",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search title or author"
            aria-label="Search books"
            className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-foreground focus:border-brand-500 focus:outline-none"
          />
        </label>
      </div>

      {shown.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted">No books match.</Card>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {shown.map((book) => {
            const mine = activeBookIds.includes(book.id);
            return (
              <li key={book.id}>
                <Card className="flex h-full flex-col overflow-hidden">
                  <div className="flex aspect-[4/5] items-center justify-center bg-surface-muted p-6">
                    {book.cover_url ? (
                      // eslint-disable-next-line @next/next/no-img-element -- covers come from the API's storage
                      <img src={book.cover_url} alt={`Cover of ${book.title}`} className="max-h-full rounded-sm object-contain shadow-lg" loading="lazy" />
                    ) : (
                      <BookOpen className="size-12 text-muted" aria-hidden />
                    )}
                  </div>
                  <div className="flex flex-1 flex-col p-4">
                    <p className="text-xs font-semibold uppercase tracking-wider text-brand-600">{book.category_label}</p>
                    <h3 className="mt-1 font-semibold leading-snug text-foreground">{book.title}</h3>
                    <p className="text-sm text-muted">{book.author}</p>
                    {book.description && <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-muted">{book.description}</p>}
                    <div className="mt-auto flex items-center justify-between gap-2 pt-4">
                      {book.available > 0 ? <Badge tone="success">{book.available === 1 ? "1 on the shelf" : `${book.available} on the shelf`}</Badge> : <Badge>All out</Badge>}
                      {mine ? (
                        <Badge tone="info">Yours</Badge>
                      ) : canRequest ? (
                        <Button size="sm" variant="outline" onClick={() => request(book)} disabled={book.available < 1 || busy === book.id}>
                          {busy === book.id ? <DotLoader label="Requesting" /> : "Request"}
                        </Button>
                      ) : (
                        <Link href={`/login?${new URLSearchParams({ next: "/dashboard/library" })}`} className="text-sm font-semibold text-brand-600 hover:underline">
                          Sign in to borrow
                        </Link>
                      )}
                    </div>
                  </div>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
