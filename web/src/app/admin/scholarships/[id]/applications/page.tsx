import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Download, Search } from "lucide-react";
import { ApplicationsBoard } from "@/components/scholarships/applications-board";
import { buttonClasses } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { REVIEW_STATUSES, STATUS_STYLES } from "@/lib/scholarship-status";
import type { ScholarshipApplication, ScholarshipStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ProgrammeHeader } from "../header";
import { loadProgramme } from "../load";

export const metadata: Metadata = { title: "Applications" };

type Filters = { status: ScholarshipStatus | null; track: string | null; search: string | null; page: number };

export default function ScholarshipApplicationsPage({ params, searchParams }: PageProps<"/admin/scholarships/[id]/applications">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] rounded-2xl" />}>
      {Promise.all([params, searchParams]).then(([{ id }, query]) => {
        const text = (key: string) => (typeof query[key] === "string" && query[key] ? (query[key] as string) : null);
        const status = text("status");
        return (
          <Board
            id={id}
            filters={{
              status: status && [...REVIEW_STATUSES, "draft"].includes(status as ScholarshipStatus) ? (status as ScholarshipStatus) : null,
              track: text("track"),
              search: text("search"),
              page: Math.max(1, Number(text("page")) || 1),
            }}
          />
        );
      })}
    </Suspense>
  );
}

async function Board({ id, filters }: { id: string; filters: Filters }) {
  const programme = await loadProgramme(id);
  const query = new URLSearchParams(Object.entries({ status: filters.status, track: filters.track, search: filters.search }).filter((entry): entry is [string, string] => Boolean(entry[1])));
  const { data: applications, meta } = await api<{ data: ScholarshipApplication[]; meta: { current_page: number; last_page: number; total: number } }>(
    `/admin/scholarships/${programme.id}/applications?${new URLSearchParams({ ...Object.fromEntries(query), page: String(filters.page) })}`,
  );
  const counts = programme.application_counts;
  const href = (changes: Partial<Record<"status" | "track" | "search" | "page", string | null>>) => {
    const next = new URLSearchParams(query);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!("page" in changes)) next.delete("page");
    const text = next.toString();
    return `/admin/scholarships/${programme.id}/applications${text ? `?${text}` : ""}`;
  };
  const statusTabs: { value: ScholarshipStatus | null; label: string; count: number }[] = [
    { value: null, label: "All submitted", count: Object.entries(counts ?? {}).reduce((sum, [status, count]) => (status === "draft" ? sum : sum + count), 0) },
    ...REVIEW_STATUSES.map((value) => ({ value, label: STATUS_STYLES[value].label, count: counts?.[value] ?? 0 })),
    { value: "draft" as const, label: "Unfinished drafts", count: counts?.draft ?? 0 },
  ];

  return (
    <>
      <ProgrammeHeader programme={programme} active="applications" />
      <div className="mb-4 flex flex-wrap gap-2">
        {statusTabs.map((tab) => (
          <Link
            key={tab.label}
            href={href({ status: tab.value })}
            aria-current={filters.status === tab.value ? "page" : undefined}
            className={cn(
              "rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition",
              filters.status === tab.value ? "bg-navy-950 text-white ring-navy-950" : "text-muted ring-border hover:text-foreground",
            )}
          >
            {tab.label} <span className="ml-1 opacity-70">{tab.count}</span>
          </Link>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <form className="flex flex-1 flex-wrap gap-2" action={`/admin/scholarships/${programme.id}/applications`}>
          {filters.status && <input type="hidden" name="status" value={filters.status} />}
          <label className="relative min-w-[200px] flex-1">
            <span className="sr-only">Search applicants</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              name="search"
              defaultValue={filters.search ?? ""}
              placeholder="Name, email or reference"
              className="h-10 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-sm text-foreground focus:border-brand-500 focus:outline-none"
            />
          </label>
          {programme.tracks.length > 0 && (
            <select name="track" defaultValue={filters.track ?? ""} aria-label="Track" className="h-10 rounded-xl border border-border bg-surface px-3 text-sm text-foreground">
              <option value="">All tracks</option>
              {programme.tracks.map((track) => (
                <option key={track} value={track}>
                  {track}
                </option>
              ))}
            </select>
          )}
          <button type="submit" className={buttonClasses({ variant: "outline", size: "sm", className: "h-10" })}>
            Filter
          </button>
        </form>
        <a href={`/files/admin/scholarships/export/${programme.id}${query.size ? `?${query}` : ""}`} className={buttonClasses({ variant: "outline", size: "sm", className: "h-10" })}>
          <Download className="size-4" /> Export CSV
        </a>
      </div>

      <ApplicationsBoard programmeId={programme.id} applications={applications} drafts={filters.status === "draft"} />

      {meta.last_page > 1 && (
        <nav className="mt-4 flex items-center justify-between text-sm" aria-label="Pages">
          <span className="text-muted">
            Page {meta.current_page} of {meta.last_page} · {meta.total} applications
          </span>
          <span className="flex gap-2">
            {meta.current_page > 1 && (
              <Link href={href({ page: String(meta.current_page - 1) })} className={buttonClasses({ variant: "outline", size: "sm" })}>
                Previous
              </Link>
            )}
            {meta.current_page < meta.last_page && (
              <Link href={href({ page: String(meta.current_page + 1) })} className={buttonClasses({ variant: "outline", size: "sm" })}>
                Next
              </Link>
            )}
          </span>
        </nav>
      )}
    </>
  );
}
