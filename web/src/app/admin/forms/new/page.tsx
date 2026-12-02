import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { FormSettings } from "@/components/forms/form-settings";
import { Skeleton } from "@/components/ui/loader";
import { hq } from "@/content/site";
import { whatsappDigits } from "@/lib/forms";
import { requireStaff } from "@/lib/session";

export const metadata: Metadata = { title: "New form" };

export default function NewFormPage() {
  return (
    <>
      <Link href="/admin/forms" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground">
        <ArrowLeft className="size-4" /> Forms
      </Link>
      <PageHeader title="New form" description="Name the page and write a short introduction. Next you'll add the questions." />
      <Suspense fallback={<Skeleton className="h-[500px] max-w-4xl rounded-2xl" />}>
        <Form />
      </Suspense>
    </>
  );
}

async function Form() {
  await requireStaff("content.manage");
  return (
    <div className="max-w-4xl">
      <FormSettings defaultWhatsApp={whatsappDigits(hq.whatsapp)} />
    </div>
  );
}
