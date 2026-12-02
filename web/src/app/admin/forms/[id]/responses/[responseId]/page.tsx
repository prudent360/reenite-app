import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { ResponseView } from "@/components/forms/response-view";
import { Skeleton } from "@/components/ui/loader";
import { ApiError, api } from "@/lib/api";
import type { FormResponse } from "@/lib/types";
import { FormHeader } from "../../header";
import { loadForm } from "../../load";

export const metadata: Metadata = { title: "Form response" };

export default function FormResponsePage({ params }: PageProps<"/admin/forms/[id]/responses/[responseId]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] rounded-2xl" />}>
      {params.then(({ id, responseId }) => (
        <Response id={id} responseId={responseId} />
      ))}
    </Suspense>
  );
}

async function Response({ id, responseId }: { id: string; responseId: string }) {
  // Open the response first: that marks it read, so the header's "new" count is right.
  let response: FormResponse;
  try {
    response = (await api<{ data: FormResponse }>(`/admin/forms/${encodeURIComponent(id)}/responses/${encodeURIComponent(responseId)}`)).data;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  }
  const form = await loadForm(id);

  return (
    <>
      <FormHeader form={form} active="responses" />
      <Link href={`/admin/forms/${form.id}/responses`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground">
        <ArrowLeft className="size-4" /> All responses
      </Link>
      <ResponseView formId={form.id} response={response} />
    </>
  );
}
