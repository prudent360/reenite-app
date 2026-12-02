import Link from "next/link";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/card";
import type { FormPage } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Back link, title and the Page & questions | Responses tabs, above each of a form's admin pages. */
export function FormHeader({ form, active }: { form: FormPage; active: "build" | "responses" }) {
  const responses = form.responses_count ?? 0;
  const unread = form.unread_count ?? 0;
  const tabs = [
    { key: "build", label: "Page & questions", href: `/admin/forms/${form.id}` },
    { key: "responses", label: responses ? `Responses (${responses})` : "Responses", href: `/admin/forms/${form.id}/responses`, badge: unread },
  ] as const;

  return (
    <>
      <Link href="/admin/forms" className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-foreground">
        <ArrowLeft className="size-4" /> Forms
      </Link>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            {form.title} {form.is_published ? <Badge tone="success">Published</Badge> : <Badge>Draft</Badge>}
          </span>
        }
        description={
          form.is_published ? (
            <a href={`/forms/${form.slug}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-foreground hover:underline">
              reenite.com/forms/{form.slug} <ExternalLink className="size-3.5" />
            </a>
          ) : (
            `reenite.com/forms/${form.slug} goes live when you switch on Published.`
          )
        }
      />
      <nav className="mb-6 flex gap-1 overflow-x-auto border-b border-border" aria-label="Form sections">
        {tabs.map((tab) => (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={active === tab.key ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold",
              active === tab.key ? "border-brand-500 text-foreground" : "border-transparent text-muted hover:text-foreground",
            )}
          >
            {tab.label}
            {"badge" in tab && tab.badge > 0 && <Badge tone="brand">{tab.badge} new</Badge>}
          </Link>
        ))}
      </nav>
    </>
  );
}
