import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { FormSkeleton } from "@/components/auth/form-skeleton";
import { TwoFactorForm } from "@/components/auth/two-factor-form";

export const metadata: Metadata = { title: "Two-step sign-in" };

export default function TwoFactorPage({ searchParams }: PageProps<"/two-factor">) {
  return (
    <>
      <AuthHeading title="Enter your code" description="Open your authenticator app and type the 6-digit code for Reenite." />
      <Suspense fallback={<FormSkeleton rows={1} />}>
        <TwoFactorForm searchParams={searchParams} />
      </Suspense>
    </>
  );
}
