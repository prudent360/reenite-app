import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { FormSkeleton } from "@/components/auth/form-skeleton";
import { Gift } from "lucide-react";
import { Alert } from "@/components/ui/card";
import { api } from "@/lib/api";
import { formatNaira } from "@/lib/utils";
import { AuthHeading } from "@/components/auth/auth-heading";
import { RegisterForm } from "@/components/auth/register-form";
import { withNext } from "@/lib/auth-links";

export const metadata: Metadata = { title: "Create account" };

export default function RegisterPage({ searchParams }: PageProps<"/register">) {
  return (
    <>
      <AuthHeading
        title="Create your account"
        description="Free to join. Order services, track filings and book workspace in one place."
      />
      <Suspense fallback={null}>
        {searchParams.then((query) => (typeof query.ref === "string" ? <ReferralBanner code={query.ref} /> : null))}
      </Suspense>
      <Suspense fallback={<FormSkeleton rows={4} />}>
        <RegisterForm searchParams={searchParams} />
      </Suspense>
      <p className="mt-8 text-center text-sm text-muted">
        Already have an account?{" "}
        <Suspense fallback={<Link href="/login" className="font-semibold text-brand-600 hover:underline">Sign in</Link>}>
          {searchParams.then((query) => (
            <Link href={withNext("/login", query.next)} className="font-semibold text-brand-600 hover:underline">
              Sign in
            </Link>
          ))}
        </Suspense>
      </p>
    </>
  );
}

/** "Ada sent you ₦2,000 off" when someone opens a referral link. Nothing for an unknown code. */
async function ReferralBanner({ code }: { code: string }) {
  let data: { referrer_first_name: string; friend_amount: number; min_spend: number };
  try {
    ({ data } = await api<{ data: typeof data }>(`/referrals/${encodeURIComponent(code)}`, { anonymous: true }));
  } catch {
    return null;
  }
  if (data.friend_amount <= 0) return null;

  return (
    <Alert tone="success" icon={Gift} className="mb-6">
      <strong>{data.referrer_first_name}</strong> sent you {formatNaira(data.friend_amount)} off your first purchase
      {data.min_spend > 0 ? ` of ${formatNaira(data.min_spend)} or more` : ""}. Create your account and we&apos;ll email you the code.
    </Alert>
  );
}
