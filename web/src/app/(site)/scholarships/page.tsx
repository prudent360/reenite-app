import type { Metadata } from "next";
import { ArrowUpRight, GraduationCap, MessageCircle } from "lucide-react";
import { PageHero } from "@/components/site/page-hero";
import { buttonClasses } from "@/components/ui/button";
import { academy, hq } from "@/content/site";

export const metadata: Metadata = {
  title: "Scholarships",
  description: "Reenite Academy tech scholarships for young people in Akwa Ibom: free training, mentoring and a place to work. Apply online.",
};

const steps = [
  { title: "Fill in the form", body: "Tell us about yourself and pick the track you want. It takes a few minutes." },
  { title: "We review applications", body: "Our team reads every application and contacts shortlisted applicants." },
  { title: "Start learning", body: "Successful applicants join the next cohort at Reenite Spaces." },
];

export default function ScholarshipsPage() {
  const open = academy.applyUrl !== "";

  return (
    <>
      <PageHero
        eyebrow={academy.name}
        title="Scholarships that open doors"
        body={`Free training, mentoring and a desk at Reenite Spaces for people ready to grow. ${
          open ? `Applications are open for the ${academy.programme}.` : "Applications for our next intake will open here soon."
        }`}
      >
        <div className="mt-8 flex flex-wrap gap-3">
          {open ? (
            <a href={academy.applyUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses({ size: "lg", variant: "light" })}>
              Apply now <ArrowUpRight className="size-5" />
            </a>
          ) : null}
          <a href={hq.whatsapp} className={buttonClasses({ size: "lg", variant: "glass" })}>
            <MessageCircle className="size-5" /> Ask a question
          </a>
        </div>
      </PageHero>

      <section className="mx-auto grid max-w-7xl gap-12 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:px-8">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Tracks</h2>
          <ul className="mt-6 grid gap-3">
            {academy.tracks.map((track) => (
              <li key={track} className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4 font-medium">
                <GraduationCap className="size-5 text-brand-500" /> {track}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-6 grid gap-5">
            {steps.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand-500 text-sm font-bold text-white">{index + 1}</span>
                <div>
                  <h3 className="font-semibold">{step.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          {open ? (
            <p className="mt-8 text-sm text-muted">
              The application form opens in Google Forms.{" "}
              <a href={academy.applyUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-brand-600 hover:underline">
                Open the form
              </a>
            </p>
          ) : null}
        </div>
      </section>
    </>
  );
}
