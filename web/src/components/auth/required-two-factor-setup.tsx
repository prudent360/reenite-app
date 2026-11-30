"use client";

import { TwoFactorSetup } from "@/components/app/two-factor-setup";
import { logout } from "@/lib/actions/auth";

/** The setup page staff land on when two-step sign-in is required and they haven't set it up. */
export function RequiredTwoFactorSetup({ email }: { email: string }) {
  return (
    <div className="space-y-6">
      {/* A full page load, so the admin area sees two-step sign-in is now on. */}
      {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination */}
      <TwoFactorSetup onDone={() => window.location.assign("/admin")} />
      <form action={signOut} className="text-center">
        <button type="submit" className="text-sm font-semibold text-muted hover:text-foreground">
          Not {email}? Sign out
        </button>
      </form>
    </div>
  );
}

async function signOut() {
  await logout();
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/login");
}
