import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { BookOpen, CloudOff } from "lucide-react";
import { LibraryShelf } from "@/components/library/library-shelf";
import { Card, EmptyState } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import { getLibrary } from "@/lib/library";
import { getOptionalUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Library",
  description: "Borrow books on business, productivity and tech from the Reenite library in Uyo. Request online and pick up at the front desk.",
};

export default function LibraryPage() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
      <span className="flex size-12 items-center justify-center rounded-md bg-brand-500 text-white">
        <BookOpen className="size-6" />
      </span>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">The Reenite library</h1>
      <p className="mt-3 max-w-2xl text-lg leading-relaxed text-muted">Request a book from your dashboard and pick it up at the front desk. Read on site or take it home.</p>
      <div className="mt-10">
        <Suspense fallback={<Skeleton className="h-96 rounded-2xl" />}>
          <Shelf />
        </Suspense>
      </div>
    </section>
  );
}

async function Shelf() {
  // Signed-in customers borrow from their dashboard, where they also see their own books.
  if ((await getOptionalUser())?.type === "customer") redirect("/dashboard/library");

  const library = await getLibrary();
  if (!library) {
    return (
      <Card>
        <EmptyState icon={CloudOff} title="The library couldn't be loaded" description="Please refresh in a moment." />
      </Card>
    );
  }
  if (library.data.length === 0) {
    return (
      <Card>
        <EmptyState icon={BookOpen} title="Books are on their way" description="We're stocking the shelves. Check back soon." />
      </Card>
    );
  }
  return <LibraryShelf books={library.data} categories={library.categories} canRequest={false} />;
}
