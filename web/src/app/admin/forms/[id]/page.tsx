import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckCircle2 } from "lucide-react";
import { FormBuilder } from "@/components/forms/form-builder";
import { FormSettings } from "@/components/forms/form-settings";
import { Alert } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { hq } from "@/content/site";
import { whatsappDigits } from "@/lib/forms";
import { FormHeader } from "./header";
import { loadForm } from "./load";

export const metadata: Metadata = { title: "Edit form" };

export default function EditFormPage({ params, searchParams }: PageProps<"/admin/forms/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[700px] rounded-2xl" />}>
      {Promise.all([params, searchParams]).then(([{ id }, query]) => (
        <Editor id={id} created={query.created === "1"} />
      ))}
    </Suspense>
  );
}

async function Editor({ id, created }: { id: string; created: boolean }) {
  const form = await loadForm(id);
  return (
    <>
      <FormHeader form={form} active="build" />
      {created && (
        <Alert tone="success" icon={CheckCircle2} className="mb-6">
          Form created. Now add your sections and questions below. When you&apos;re ready, switch on Published and save the page.
        </Alert>
      )}
      <div className="max-w-4xl space-y-6">
        <FormSettings form={form} defaultWhatsApp={whatsappDigits(hq.whatsapp)} />
        <FormBuilder formId={form.id} initial={form.fields ?? []} responseCount={form.responses_count ?? 0} />
      </div>
    </>
  );
}
