import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Clock } from "lucide-react";
import { PublicForm } from "@/components/forms/public-form";
import { Skeleton } from "@/components/ui/loader";
import { hq } from "@/content/site";
import { getFormPage, whatsappDigits } from "@/lib/forms";

export async function generateMetadata({ params }: PageProps<"/forms/[slug]">): Promise<Metadata> {
  const form = await getFormPage((await params).slug);
  if (!form) return { title: "Form" };
  return { title: form.title, description: form.intro?.split("\n")[0] ?? undefined };
}

export default function FormPageRoute({ params }: PageProps<"/forms/[slug]">) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto my-10 h-[700px] max-w-3xl rounded-2xl" />}>
      {params.then(({ slug }) => (
        <FormPageView slug={slug} />
      ))}
    </Suspense>
  );
}

/** Roughly how long the form takes: about 5 seconds a question, rounded up to whole minutes. */
function minutes(count: number): number {
  return Math.max(1, Math.ceil((count * 5) / 60));
}

async function FormPageView({ slug }: { slug: string }) {
  const form = await getFormPage(slug);
  if (!form) notFound();

  const questions = (form.fields ?? []).filter((field) => field.type !== "section").length;
  const [lead, ...rest] = (form.intro ?? "").split(/\n\s*\n/).filter(Boolean);

  return (
    <>
      <section className="bg-navy-950 text-white">
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 md:py-16">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {form.eyebrow && <p className="text-xs font-semibold uppercase tracking-widest text-brand-400">{form.eyebrow}</p>}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-navy-100">
              <Clock className="size-3.5" /> Takes about {minutes(questions)} minute{minutes(questions) === 1 ? "" : "s"}
            </span>
          </div>
          <h1 className="mt-4 text-3xl font-bold leading-[1.15] sm:text-4xl">{form.title}</h1>
          {lead && <p className="mt-4 text-lg leading-relaxed text-navy-100">{lead}</p>}
          {rest.map((paragraph) => (
            <p key={paragraph} className="mt-3 leading-relaxed text-navy-200">
              {paragraph}
            </p>
          ))}
        </div>
      </section>

      <div className="bg-background">
        <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 md:py-14">
          <PublicForm form={form} whatsappNumber={form.whatsapp_number || whatsappDigits(hq.whatsapp)} />
        </div>
      </div>
    </>
  );
}
