import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { PageHeader } from "@/components/app/page-header";
import { StaffBookingForm } from "@/components/admin/bookings/staff-booking-form";
import { Skeleton } from "@/components/ui/loader";
import { api } from "@/lib/api";
import { can, requireStaff } from "@/lib/session";
import type { StaffBookingOptions } from "@/lib/types";

export const metadata: Metadata = { title: "New booking" };

export default function NewBookingPage() {
  return (
    <>
      <PageHeader title="New booking" description="Book a space for a customer: someone at the desk, on the phone, or a visit that already happened." />
      <Suspense fallback={<Skeleton className="h-[560px] rounded-2xl" />}>
        <Form />
      </Suspense>
    </>
  );
}

async function Form() {
  const staff = await requireStaff();
  if (!can(staff, "bookings.manage")) redirect("/admin/bookings");
  const { data } = await api<{ data: StaffBookingOptions }>("/admin/bookings/new/options");
  return <StaffBookingForm options={data} />;
}
