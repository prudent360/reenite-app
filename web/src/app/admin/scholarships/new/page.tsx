import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ProgrammeForm } from "@/components/scholarships/programme-form";
import { Skeleton } from "@/components/ui/loader";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "New scholarship" };

export default function NewScholarshipPage() {
  return (
    <>
      <Link href="/admin/scholarships" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground">
        <ArrowLeft className="size-4" /> Scholarships
      </Link>
      <PageHeader title="New scholarship" description="Describe the programme. Next you'll build its application form." />
      <Suspense fallback={<Skeleton className="h-[600px] rounded-2xl" />}>
        <Form />
      </Suspense>
    </>
  );
}

async function Form() {
  await requireStaff("scholarships.manage");
  return <ProgrammeForm />;
}
