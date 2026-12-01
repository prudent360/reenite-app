import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { BooksAdmin } from "@/components/library/books-admin";
import { LoansAdmin } from "@/components/library/loans-admin";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { can, requireStaff } from "@/lib/session";
import type { BookLoan, LibraryBook } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Library" };

type LoanTab = "requested" | "out" | "overdue" | "history";

export default function AdminLibraryPage({ searchParams }: PageProps<"/admin/library">) {
  return (
    <>
      <PageHeader title="Library" description="Hand over requested books, take them back, and keep the shelf up to date." />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        {searchParams.then((query) => (
          <Library tab={typeof query.tab === "string" ? query.tab : "requests"} status={typeof query.status === "string" ? query.status : "requested"} />
        ))}
      </Suspense>
    </>
  );
}

async function Library({ tab, status }: { tab: string; status: string }) {
  const staff = await requireStaff("bookings.manage");
  const canEditBooks = can(staff, "workspace.manage");
  const showBooks = tab === "books" && canEditBooks;
  const loanStatus: LoanTab = (["requested", "out", "overdue", "history"] as const).includes(status as LoanTab) ? (status as LoanTab) : "requested";

  const tabs = [
    { key: "requests", label: "Requests and loans", href: "/admin/library" },
    ...(canEditBooks ? [{ key: "books", label: "Books", href: "/admin/library?tab=books" }] : []),
  ];

  return (
    <div className="space-y-6">
      {tabs.length > 1 && (
        <nav className="flex gap-1 border-b border-border" aria-label="Library sections">
          {tabs.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              aria-current={(showBooks ? "books" : "requests") === item.key ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold",
                (showBooks ? "books" : "requests") === item.key ? "border-brand-500 text-foreground" : "border-transparent text-muted hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      )}
      {showBooks ? <Books /> : <Loans status={loanStatus} />}
    </div>
  );
}

async function Books() {
  const { data } = await api<{ data: LibraryBook[] }>("/admin/library/books");
  return <BooksAdmin books={data} />;
}

async function Loans({ status }: { status: LoanTab }) {
  const { data, counts } = await api<{ data: BookLoan[]; counts: Record<"requested" | "out" | "overdue", number> }>(`/admin/library/loans?status=${status}`);
  return <LoansAdmin loans={data} counts={counts} status={status} />;
}
