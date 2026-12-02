import type { Metadata } from "next";
import { Suspense } from "react";
import { GraduationCap } from "lucide-react";
import { PageHero } from "@/components/site/page-hero";
import { ProgrammeCard } from "@/components/scholarships/scholarship-bits";
import { Card, EmptyState } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { getScholarships } from "@/lib/scholarships";

export const metadata: Metadata = {
  title: "Scholarships",
  description: "Reenite scholarships for young people in Akwa Ibom: free training, mentoring and a place to work. See what's open and apply online.",
};

export default function ScholarshipsPage() {
  return (
    <>
      <PageHero
        eyebrow="Reenite Academy"
        title="Scholarships that open doors"
        body="Free training, mentoring and a desk at Reenite Spaces for people ready to grow. See what's open and apply online in minutes."
      />
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <Suspense fallback={<Skeleton className="h-80 rounded-2xl" />}>
          <Programmes />
        </Suspense>
      </section>
    </>
  );
}

async function Programmes() {
  const programmes = await getScholarships();
  if (programmes.length === 0) {
    return (
      <Card>
        <EmptyState icon={GraduationCap} title="No scholarships open right now" description="Our next intake will be announced here. Follow us on social media to hear first." />
      </Card>
    );
  }
  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {programmes.map((programme) => (
        <ProgrammeCard key={programme.id} programme={programme} />
      ))}
    </div>
  );
}
