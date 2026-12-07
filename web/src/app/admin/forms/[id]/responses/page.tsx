import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, Download, Inbox, Search } from "lucide-react";
import { Button, ButtonLink, buttonClasses } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import type { FormResponseRow } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";
import { FormHeader } from "../header";
import { loadForm } from "../load";

export const metadata: Metadata = { title: "Form responses" };

type Meta = { current_page: number; last_page: number; total: number };

export default function FormResponsesPage({ params, searchParams }: PageProps<"/admin/forms/[id]/responses">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] rounded-2xl" />}>
      {Promise.all([params, searchParams]).then(([{ id }, query]) => (
        <Responses id={id} search={typeof query.search === "string" ? query.search : ""} page={Number(query.page) || 1} />
      ))}
    </Suspense>
  );
}

async function Responses({ id, search, page }: { id: string; search: string; page: number }) {
  const form = await loadForm(id);
  const query = new URLSearchParams({ page: String(page), ...(search ? { search } : {}) });
  const { data: responses, meta } = await api<{ data: FormResponseRow[]; meta: Meta }>(`/admin/forms/${form.id}/responses?${query}`);
  const pageHref = (target: number) => `/admin/forms/${form.id}/responses?${new URLSearchParams({ page: String(target), ...(search ? { search } : {}) })}`;

  return (
    <>
      <FormHeader form={form} active="responses" />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form className="relative w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            name="search"
            defaultValue={search}
            placeholder="Search name, phone or reference"
            className="w-full rounded-xl border border-border bg-surface py-2.5 pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15"
          />
        </form>
        {(form.responses_count ?? 0) > 0 && (
          <a href={`/files/admin/forms/${form.id}/export`} className={buttonClasses({ variant: "outline", size: "sm" })}>
            <Download className="size-4" /> Download spreadsheet
          </a>
        )}
      </div>

      {responses.length === 0 ? (
        <Card>
          <EmptyState
            icon={Inbox}
            title={search ? "No matching responses" : "No responses yet"}
            description={search ? "Try another name, number or reference." : form.is_published ? `Share reenite.com/forms/${form.slug} to start collecting answers.` : "Publish the form, then share its link."}
            action={search ? <ButtonLink href={`/admin/forms/${form.id}/responses`} variant="outline">Clear search</ButtonLink> : undefined}
          />
        </Card>
      ) : (
        <Card>
          <ul className="divide-y divide-border">
            {responses.map((response) => (
              <li key={response.id}>
                <Link href={`/admin/forms/${form.id}/responses/${response.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-surface-muted/60">
                  <span className={response.is_read ? "size-2 shrink-0" : "size-2 shrink-0 rounded-full bg-brand-500"} aria-label={response.is_read ? undefined : "New"} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <span className={response.is_read ? "font-medium text-foreground" : "font-semibold text-foreground"} data-private>{response.name}</span>
                      {!response.is_read && <Badge tone="brand">New</Badge>}
                    </p>
                    <p className="truncate text-sm text-muted">
                      {response.phone}
                      {response.email ? ` · ${response.email}` : ""}
                    </p>
                  </div>
                  <div className="hidden text-right text-sm sm:block">
                    <p className="font-mono text-xs text-muted">{response.reference}</p>
                    <p className="text-muted">{response.created_at ? formatDateTime(response.created_at) : ""}</p>
                  </div>
                  <ArrowRight className="size-4 shrink-0 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
          {meta.last_page > 1 && (
            <div className="flex items-center justify-between border-t border-border px-5 py-3 text-sm">
              <p className="text-muted">
                Page {meta.current_page} of {meta.last_page} · {meta.total} responses
              </p>
              <div className="flex gap-2">
                {meta.current_page > 1 ? <ButtonLink href={pageHref(meta.current_page - 1)} variant="outline" size="sm">Previous</ButtonLink> : <Button variant="outline" size="sm" disabled>Previous</Button>}
                {meta.current_page < meta.last_page ? <ButtonLink href={pageHref(meta.current_page + 1)} variant="outline" size="sm">Next</ButtonLink> : <Button variant="outline" size="sm" disabled>Next</Button>}
              </div>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
