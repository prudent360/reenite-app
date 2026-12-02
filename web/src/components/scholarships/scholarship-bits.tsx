import Image from "next/image";
import Link from "next/link";
import { ArrowRight, CalendarClock, GraduationCap, Users } from "lucide-react";
import { Badge } from "@/components/ui/card";
import type { ScholarshipProgramme } from "@/lib/types";
import { formatDate, formatDateTime } from "@/lib/utils";

const PHASES: Record<ScholarshipProgramme["phase"], { label: string; tone: "success" | "info" | "neutral" | "warning" }> = {
  open: { label: "Applications open", tone: "success" },
  upcoming: { label: "Opening soon", tone: "info" },
  closed: { label: "Applications closed", tone: "neutral" },
  draft: { label: "Not published", tone: "warning" },
};

export function PhaseBadge({ phase }: { phase: ScholarshipProgramme["phase"] }) {
  return (
    <Badge tone={PHASES[phase].tone} className="w-fit">
      {PHASES[phase].label}
    </Badge>
  );
}

/** "Closes 14 Jan 2027, 11:59pm", "Opens 1 Dec 2026" or "Closed 3 Nov 2026". */
export function deadlineText(programme: Pick<ScholarshipProgramme, "phase" | "opens_at" | "closes_at">): string | null {
  if (programme.phase === "upcoming" && programme.opens_at) return `Opens ${formatDate(programme.opens_at)}`;
  if (programme.phase === "closed" && programme.closes_at) return `Closed ${formatDate(programme.closes_at)}`;
  if (programme.closes_at) return `Closes ${formatDateTime(programme.closes_at)}`;
  return programme.phase === "open" ? "Open now" : null;
}

/** A programme in the public list. */
export function ProgrammeCard({ programme }: { programme: ScholarshipProgramme }) {
  const deadline = deadlineText(programme);
  return (
    <Link
      href={`/scholarships/${programme.slug}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative aspect-[16/9] bg-navy-950">
        {programme.cover_url ? (
          <Image src={programme.cover_url} alt="" fill sizes="(min-width: 1024px) 400px, 100vw" className="object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center">
            <GraduationCap className="size-14 text-brand-400" />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col p-5">
        <PhaseBadge phase={programme.phase} />
        <h2 className="mt-3 text-xl font-semibold text-foreground">{programme.title}</h2>
        {programme.summary && <p className="mt-2 text-sm leading-relaxed text-muted">{programme.summary}</p>}
        <ul className="mt-4 space-y-1.5 text-sm text-foreground">
          {deadline && (
            <li className="flex items-center gap-2">
              <CalendarClock className="size-4 text-brand-500" /> {deadline}
            </li>
          )}
          {programme.places && (
            <li className="flex items-center gap-2">
              <Users className="size-4 text-brand-500" /> {programme.places} places
            </li>
          )}
        </ul>
        <span className="mt-auto flex items-center gap-1.5 pt-5 text-sm font-semibold text-brand-600">
          Read more <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}
