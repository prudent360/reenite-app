import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, CalendarCheck, CalendarClock, Check, ChevronDown, GraduationCap, Layers, Users } from "lucide-react";
import { deadlineText, PhaseBadge } from "@/components/scholarships/scholarship-bits";
import { buttonClasses } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/loader";
import { getScholarship } from "@/lib/scholarships";
import { formatDate } from "@/lib/utils";

export async function generateMetadata({ params }: PageProps<"/scholarships/[slug]">): Promise<Metadata> {
  const programme = await getScholarship((await params).slug);
  return programme ? { title: programme.title, description: programme.summary ?? undefined } : { title: "Scholarship" };
}

export default function ScholarshipPage({ params }: PageProps<"/scholarships/[slug]">) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto my-10 h-[600px] max-w-7xl rounded-2xl" />}>
      {params.then(({ slug }) => (
        <Programme slug={slug} />
      ))}
    </Suspense>
  );
}

async function Programme({ slug }: { slug: string }) {
  const programme = await getScholarship(slug);
  if (!programme) notFound();

  const deadline = deadlineText(programme);
  const facts = [
    deadline && { icon: CalendarClock, label: "Deadline", value: deadline },
    programme.places && { icon: Users, label: "Places", value: `${programme.places}` },
    programme.starts_on && { icon: CalendarCheck, label: "Programme starts", value: formatDate(programme.starts_on) },
    programme.tracks.length > 0 && { icon: Layers, label: "Tracks", value: programme.tracks.join(", ") },
  ].filter(Boolean) as { icon: typeof Users; label: string; value: string }[];
  const apply = programme.is_open && (
    <a href={`/scholarships/${programme.slug}/apply`} className={buttonClasses({ size: "lg", className: "w-full sm:w-auto" })}>
      Apply now
    </a>
  );

  return (
    <>
      <section className="bg-navy-950 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 md:py-16 lg:grid-cols-[1.2fr_1fr] lg:px-8">
          <div>
            <Link href="/scholarships" className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-200 hover:text-white">
              <ArrowLeft className="size-4" /> All scholarships
            </Link>
            <div className="mt-5">
              <PhaseBadge phase={programme.phase} />
            </div>
            <h1 className="mt-3 text-4xl font-bold leading-[1.1] sm:text-5xl">{programme.title}</h1>
            {programme.summary && <p className="mt-4 max-w-2xl text-lg leading-relaxed text-navy-100">{programme.summary}</p>}
            <div className="mt-8 flex flex-wrap items-center gap-4">
              {apply}
              {programme.phase === "upcoming" && <p className="text-navy-100">Applications open {programme.opens_at ? formatDate(programme.opens_at) : "soon"}.</p>}
              {programme.phase === "closed" && <p className="text-navy-100">Applications for this intake have closed.</p>}
            </div>
          </div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-navy-900">
            {programme.cover_url ? (
              <Image src={programme.cover_url} alt="" fill priority sizes="(min-width: 1024px) 520px, 100vw" className="object-cover" />
            ) : (
              <div className="flex size-full items-center justify-center">
                <GraduationCap className="size-20 text-brand-400" />
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:px-8">
        <div className="space-y-12">
          {programme.description && (
            <div>
              <h2 className="text-2xl font-semibold text-foreground">About the programme</h2>
              <div className="mt-4 space-y-4 leading-relaxed text-muted">
                {programme.description.split(/\n{2,}/).map((paragraph, index) => (
                  <p key={index} className="whitespace-pre-line">
                    {paragraph}
                  </p>
                ))}
              </div>
            </div>
          )}
          <div className="grid gap-10 md:grid-cols-2">
            <List title="What's covered" items={programme.benefits} />
            <List title="Who can apply" items={programme.eligibility} />
          </div>
          {programme.faqs.length > 0 && (
            <div>
              <h2 className="text-2xl font-semibold text-foreground">Questions</h2>
              <div className="mt-4 divide-y divide-border rounded-2xl border border-border bg-surface">
                {programme.faqs.map((faq) => (
                  <details key={faq.question} className="group p-5">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-foreground">
                      {faq.question}
                      <ChevronDown className="size-4 shrink-0 text-muted transition group-open:rotate-180" />
                    </summary>
                    <p className="mt-3 whitespace-pre-line leading-relaxed text-muted">{faq.answer}</p>
                  </details>
                ))}
              </div>
            </div>
          )}
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
            <h2 className="font-semibold text-foreground">Key details</h2>
            <dl className="mt-4 space-y-4">
              {facts.map((fact) => (
                <div key={fact.label} className="flex gap-3">
                  <fact.icon className="mt-0.5 size-5 shrink-0 text-brand-500" />
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted">{fact.label}</dt>
                    <dd className="font-medium text-foreground">{fact.value}</dd>
                  </div>
                </div>
              ))}
            </dl>
            {programme.is_open && (
              <div className="mt-6 border-t border-border pt-6">
                <a href={`/scholarships/${programme.slug}/apply`} className={buttonClasses({ size: "lg", className: "w-full" })}>
                  Apply now
                </a>
                <p className="mt-3 text-center text-xs text-muted">You&apos;ll sign in or create a free account. Your answers save as you go.</p>
              </div>
            )}
          </div>
        </aside>
      </section>
    </>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h2 className="text-2xl font-semibold text-foreground">{title}</h2>
      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item} className="flex gap-3 text-foreground">
            <Check className="mt-0.5 size-5 shrink-0 text-brand-500" strokeWidth={2.5} /> {item}
          </li>
        ))}
      </ul>
    </div>
  );
}
