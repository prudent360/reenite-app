import Link from "next/link";
import { cn } from "@/lib/utils";

/** Details | Application form | Applications, under a programme's header in the admin. */
export function ProgrammeTabs({ id, active, submitted }: { id: number; active: "details" | "form" | "applications"; submitted?: number }) {
  const tabs = [
    { key: "details", label: "Details", href: `/admin/scholarships/${id}` },
    { key: "form", label: "Application form", href: `/admin/scholarships/${id}/form` },
    { key: "applications", label: submitted ? `Applications (${submitted})` : "Applications", href: `/admin/scholarships/${id}/applications` },
  ] as const;

  return (
    <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-border" aria-label="Scholarship sections">
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={active === tab.key ? "page" : undefined}
          className={cn(
            "-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold",
            active === tab.key ? "border-brand-500 text-foreground" : "border-transparent text-muted hover:text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

/** Applications that have been submitted (every status except draft). */
export function submittedCount(counts: Record<string, number> | undefined): number {
  return Object.entries(counts ?? {}).reduce((sum, [status, count]) => (status === "draft" ? sum : sum + count), 0);
}
