import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardBooking } from "@/components/booking/dashboard-booking";
import { PublicReviewsSection } from "@/components/growth/public-reviews";
import { bookingPreset } from "@/lib/booking-format";

export const metadata: Metadata = { title: "Book a space" };

/** Opens the booking at the Time step with this space chosen. */
export default function DashboardBookSpacePage({ params, searchParams }: PageProps<"/dashboard/workspace/book/[slug]">) {
  return (
    <>
      <DashboardBooking slug={params.then(({ slug }) => slug)} preset={searchParams.then(bookingPreset)} />
      <Suspense fallback={null}>
        {params.then(({ slug }) => (
          <PublicReviewsSection kind="space" slug={slug} />
        ))}
      </Suspense>
    </>
  );
}
