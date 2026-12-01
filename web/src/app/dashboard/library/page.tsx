import type { Metadata } from "next";
import { Suspense } from "react";
import { BookOpen } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { LibraryShelf } from "@/components/library/library-shelf";
import { MyLoans } from "@/components/library/my-loans";
import { Card, EmptyState } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { requireCustomer } from "@/lib/session";
import type { BookLoan, LibraryShelf as Shelf } from "@/lib/types";

export const metadata: Metadata = { title: "Library" };

export default function DashboardLibraryPage() {
  return (
    <>
      <PageHeader title="Library" description="Request a book and pick it up at the front desk." />
      <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
        <Library />
      </Suspense>
    </>
  );
}

async function Library() {
  const user = await requireCustomer();
  // Fresh, not cached: availability must be current when someone is about to request.
  const [shelf, { data: loans }] = await Promise.all([api<Shelf>("/library"), api<{ data: BookLoan[] }>("/library/loans")]);
  const active = loans.filter((loan) => loan.status === "requested" || loan.status === "collected").map((loan) => loan.book.id);
  // Team members who can only view, and staff signed in as the customer, can still browse.
  const canRequest = !user.team_access || user.team_access.role === "manager";

  return (
    <div className="space-y-8">
      <MyLoans loans={loans} loanDays={shelf.loan_days} />
      {shelf.data.length === 0 ? (
        <Card>
          <EmptyState icon={BookOpen} title="Books are on their way" description="We're stocking the shelves. Check back soon." />
        </Card>
      ) : (
        <LibraryShelf books={shelf.data} categories={shelf.categories} canRequest={canRequest} activeBookIds={active} />
      )}
    </div>
  );
}
