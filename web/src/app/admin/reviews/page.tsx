import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { ReviewsAdmin } from "@/components/admin/reviews-admin";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireStaff } from "@/lib/session";
import type { AdminReview } from "@/lib/types";

export const metadata: Metadata = { title: "Reviews" };

type Meta = { current_page: number; last_page: number; total: number; average: number; count: number };

export default function ReviewsPage({ searchParams }: PageProps<"/admin/reviews">) {
  return (
    <>
      <PageHeader title="Reviews" description="What customers say about spaces and services. Hide anything abusive and reply publicly." />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        {searchParams.then((query) => (
          <Reviews query={query} />
        ))}
      </Suspense>
    </>
  );
}

async function Reviews({ query }: { query: Record<string, string | string[] | undefined> }) {
  await requireStaff("content.manage");
  const filters = Object.fromEntries(["rating", "status", "about", "page"].flatMap((key) => (typeof query[key] === "string" && query[key] ? [[key, query[key] as string]] : [])));
  const { data, meta } = await api<{ data: AdminReview[]; meta: Meta }>(`/admin/reviews?${new URLSearchParams(filters)}`);

  return <ReviewsAdmin reviews={data} meta={meta} filters={filters} />;
}
