import type { Metadata } from "next";
import { Suspense } from "react";
import { Star } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ReviewList } from "@/components/growth/review-form";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireCustomer } from "@/lib/session";
import type { ReviewPrompt } from "@/lib/types";

export const metadata: Metadata = { title: "Rate your visits" };

/** Opened from the "session ended" email (?booking=REF) or the dashboard. */
export default function ReviewPage({ searchParams }: PageProps<"/dashboard/review">) {
  return (
    <>
      <PageHeader title="How did it go?" description="Rate your recent bookings and orders. Reviews show on our website with your first name and initial." />
      <Suspense fallback={<Skeleton className="h-96 max-w-3xl rounded-2xl" />}>
        {searchParams.then((query) => (
          <Reviews focus={typeof query.booking === "string" ? `booking:${query.booking}` : typeof query.order === "string" ? `order:${query.order}` : null} />
        ))}
      </Suspense>
    </>
  );
}

async function Reviews({ focus }: { focus: string | null }) {
  await requireCustomer();
  const { data } = await api<{ data: ReviewPrompt[] }>("/reviews/prompts");

  if (data.length === 0) {
    return (
      <Card className="max-w-3xl p-8 text-center">
        <Star className="mx-auto size-8 text-muted" />
        <p className="mt-3 font-semibold text-foreground">Nothing to rate yet</p>
        <p className="mt-1 text-sm text-muted">Finished bookings and completed orders from the last 60 days appear here.</p>
      </Card>
    );
  }

  // The one they came to rate goes first.
  const ordered = focus ? [...data].sort((a, b) => Number(`${b.kind}:${b.reference}` === focus) - Number(`${a.kind}:${a.reference}` === focus)) : data;

  return <ReviewList prompts={ordered} focus={focus} />;
}
