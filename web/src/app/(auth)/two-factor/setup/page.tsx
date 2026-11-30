import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AuthHeading } from "@/components/auth/auth-heading";
import { FormSkeleton } from "@/components/auth/form-skeleton";
import { RequiredTwoFactorSetup } from "@/components/auth/required-two-factor-setup";
import { getOptionalUser, homeFor } from "@/lib/session";

export const metadata: Metadata = { title: "Set up two-step sign-in" };

export default function TwoFactorSetupPage() {
  return (
    <>
      <AuthHeading
        title="Set up two-step sign-in"
        description="Your team requires it for staff accounts. After your password, you'll also type a code from an app on your phone, so a leaked password alone can't open the admin area."
      />
      <Suspense fallback={<FormSkeleton rows={2} />}>
        <Setup />
      </Suspense>
    </>
  );
}

async function Setup() {
  const user = await getOptionalUser();
  if (!user) redirect("/login");
  if (!user.must_set_up_two_factor) redirect(homeFor(user));
  return <RequiredTwoFactorSetup email={user.email} />;
}
