import { Info } from "lucide-react";
import { Alert } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/loader";
import type { User } from "@/lib/types";
import { PasswordForm, ProfileForm } from "./profile-forms";
import { TwoFactorCard } from "./two-factor-card";

export function SettingsContent({ user }: { user: User }) {
  if (user.team_access) {
    return (
      <Alert tone="info" icon={Info} title={`These are ${user.name}'s settings`} className="max-w-3xl">
        Only {user.name} can change their profile, password and sign-in settings.
      </Alert>
    );
  }
  return (
    <div className="grid max-w-3xl gap-6">
      <ProfileForm user={{ name: user.name, email: user.email, phone: user.phone, phone_verified: user.phone_verified, can_verify_phone: user.can_verify_phone, whatsapp_updates: user.whatsapp_updates }} whatsapp={user.type === "customer"} />
      <PasswordForm />
      {/* Staff signed in as the customer, and team members, can't change sign-in settings. */}
      {!user.signed_in_by && !user.team_access && <TwoFactorCard enabled={user.two_factor_enabled ?? false} required={user.two_factor_required ?? false} />}
    </div>
  );
}

export function SettingsSkeleton() {
  return (
    <div className="grid max-w-3xl gap-6" aria-busy>
      <Skeleton className="h-80 rounded-2xl" />
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}
