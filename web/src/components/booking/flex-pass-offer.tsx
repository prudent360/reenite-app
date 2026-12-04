import Link from "next/link";
import { Ticket } from "lucide-react";
import { BuyPlanButton } from "@/components/booking/buy-plan-button";
import { buttonClasses } from "@/components/ui/button";
import type { PassPlan, Space } from "@/lib/types";
import { formatNaira } from "@/lib/utils";

/** Pass plans that cover this space: its type is allowed, at its location (or any location). */
export function passesFor(plans: PassPlan[], space: Space): PassPlan[] {
  return plans.filter((plan) => (plan.space_type_ids ?? []).includes(space.space_type_id) && (plan.location_id === null || plan.location_id === space.location_id));
}

/** "about ₦3,750 a visit". */
function perUse(plan: PassPlan): string {
  const unit = plan.credit_type === "hours" ? "an hour" : "a visit";
  return `about ${formatNaira(Math.round(plan.price / Math.max(1, plan.credits) / 100) * 100)} ${unit}`;
}

/**
 * On the booking form, for people who'd save with a flex pass. Signed-in customers buy it here
 * (an invoice opens to pay, then they book with the pass); guests are asked to sign in first.
 */
export function FlexPassOffer({ plans, signedIn }: { plans: PassPlan[]; signedIn: boolean }) {
  if (plans.length === 0) return null;

  return (
    <div className="rounded-xl border border-brand-500/30 bg-brand-50/60 p-4 dark:bg-brand-500/10">
      <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <Ticket className="size-4 text-brand-500" /> Coming in often? Get a flex pass
      </p>
      <p className="mt-0.5 text-sm text-muted">Pay once for a set number of visits and choose your days. Then use the pass when you book each visit.</p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {plans.map((plan) => (
          <li key={plan.id} className="flex flex-col gap-3 rounded-lg border border-border bg-surface p-3">
            <div className="flex-1">
              <p className="font-semibold text-foreground">{plan.name}</p>
              <p className="text-sm text-foreground">
                {formatNaira(plan.price)}
                <span className="text-muted">/{plan.period}</span>
              </p>
              <p className="text-sm font-medium text-brand-600">{perUse(plan).replace(/^a/, "A")}</p>
            </div>
            {signedIn ? (
              <BuyPlanButton kind="passes" planId={plan.id} label={`Get ${plan.name}`} />
            ) : (
              <Link href={`/login?next=${encodeURIComponent("/dashboard/workspace#plans")}`} className={buttonClasses({ variant: "outline", size: "sm", className: "w-full" })}>
                Sign in to get it
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
