import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowRight, NotebookPen, Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { ButtonLink } from "@/components/ui/button";
import { Badge, Card, EmptyState } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireStaff } from "@/lib/session";
import type { FormPage } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export const metadata: Metadata = { title: "Forms" };

export default function AdminFormsPage() {
  return (
    <>
      <PageHeader
        title="Forms"
        description="Build pages with questions (briefs, questionnaires, requests) and read the answers people send."
        actions={
          <ButtonLink href="/admin/forms/new">
            <Plus className="size-4" /> New form
          </ButtonLink>
        }
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Forms />
      </Suspense>
    </>
  );
}

async function Forms() {
  await requireStaff("content.manage");
  const { data: forms } = await api<{ data: FormPage[] }>("/admin/forms");

  if (forms.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={NotebookPen}
          title="No forms yet"
          description="Create one, add its questions, then publish it and share the link."
          action={<ButtonLink href="/admin/forms/new">New form</ButtonLink>}
        />
      </Card>
    );
  }

  return (
    <Card>
      <ul className="divide-y divide-border">
        {forms.map((form) => (
          <li key={form.id}>
            <Link href={`/admin/forms/${form.id}`} className="flex flex-col gap-3 px-5 py-4 hover:bg-surface-muted/60 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-foreground">{form.title}</p>
                  {form.is_published ? <Badge tone="success">Published</Badge> : <Badge>Draft</Badge>}
                  {(form.unread_count ?? 0) > 0 && <Badge tone="brand">{form.unread_count} new</Badge>}
                </div>
                <p className="truncate text-sm text-muted">reenite.com/forms/{form.slug}</p>
              </div>
              <dl className="flex gap-6 text-sm">
                <div>
                  <dt className="text-xs text-muted">Responses</dt>
                  <dd className="font-semibold text-foreground">{form.responses_count ?? 0}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Latest</dt>
                  <dd className="font-semibold text-foreground">{form.last_response_at ? formatDateTime(form.last_response_at) : "None yet"}</dd>
                </div>
              </dl>
              <ArrowRight className="hidden size-4 text-muted sm:block" />
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}
