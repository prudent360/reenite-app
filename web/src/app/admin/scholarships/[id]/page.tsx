import type { Metadata } from "next";
import { Suspense } from "react";
import { ProgrammeForm } from "@/components/scholarships/programme-form";
import { Skeleton } from "@/components/ui/loader";
import { ProgrammeHeader } from "./header";
import { loadProgramme } from "./load";

export const metadata: Metadata = { title: "Scholarship" };

export default function ScholarshipDetailsPage({ params }: PageProps<"/admin/scholarships/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] rounded-2xl" />}>
      {params.then(({ id }) => (
        <Details id={id} />
      ))}
    </Suspense>
  );
}

async function Details({ id }: { id: string }) {
  const programme = await loadProgramme(id);
  return (
    <>
      <ProgrammeHeader programme={programme} active="details" />
      <ProgrammeForm key={`${programme.id}-${programme.cover_url}`} programme={programme} />
    </>
  );
}
