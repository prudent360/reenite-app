"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";
import { bookingUrl, memberships, virtualAddressPlans } from "@/content/site";
import type { PassPlan } from "@/lib/types";
import { cn, formatNaira } from "@/lib/utils";

/** Where passes and memberships are bought on this site (signed-in customers, from their dashboard). */
const MEMBERSHIP_PAGE = "/dashboard/workspace#plans";

/** `period` is what the price covers ("month" unless said); `href` overrides where the tab says to buy. */
type Plan = { name: string; price: number; featured?: boolean; features: string[]; note: string; period?: string; href?: string };

/** `signUp` is where each plan is bought. */
type PlanTab = { key: "flex" | "membership" | "virtual-address"; label: string; title: string; intro: string; plans: Plan[]; badge: string; signUp: string };

const tabs: PlanTab[] = [
  {
    key: "membership",
    label: "Membership",
    title: "Work here often? Pay less.",
    signUp: `${bookingUrl}/register?redirect=%2Fmembership`,
    intro: "Subscribe and get a member code that takes money off every booking at checkout.",
    badge: "Best value",
    plans: memberships.map((plan) => ({ ...plan, note: `${plan.discount}% off all bookings` })),
  },
  {
    key: "virtual-address",
    label: "Virtual address",
    title: "A proper address for your business",
    // Applied for on this site, from the dashboard (visitors are asked to sign in first).
    signUp: "/dashboard/mailbox/apply",
    intro: "A professional home for your business, without paying for an office.",
    badge: "Most popular",
    plans: virtualAddressPlans.map((plan) => ({ ...plan, note: `Best for ${plan.bestFor[0]!.toLowerCase()}${plan.bestFor.slice(1)}` })),
  },
];

/** "About ₦3,750 a visit": what each visit (or hour) of a pass works out at. */
function perUse(plan: PassPlan): string {
  const unit = plan.credit_type === "hours" ? "an hour" : "a visit";
  return plan.credits > 0 ? `About ${formatNaira(Math.round(plan.price / plan.credits / 100) * 100)} ${unit}` : plan.allowance;
}

/** Pass plans on sale (set up under Admin > Passes & memberships) as a "Flex passes" tab. */
function flexTab(passes: PassPlan[]): PlanTab {
  return {
    key: "flex",
    label: "Flex passes",
    title: "Come in on your own schedule",
    signUp: MEMBERSHIP_PAGE,
    intro: "Not here every day? Get a set number of visits each week or month and choose the days that suit you.",
    badge: "Most flexible",
    plans: passes.map((plan) => ({
      name: plan.name,
      price: plan.price,
      period: plan.period,
      note: perUse(plan),
      href: MEMBERSHIP_PAGE,
      features: [
        `${plan.allowance.charAt(0).toUpperCase()}${plan.allowance.slice(1)}, on the days you choose`,
        ...(plan.space_types?.length ? [`For the ${plan.space_types.join(", ")}`] : []),
        ...(plan.location ? [`At ${plan.location}`] : []),
        "Book each visit from your dashboard",
      ],
    })),
  };
}

/**
 * Flex passes, membership and virtual address plans, switched with a tab like on book.reenite.com.
 * The Flex passes tab shows when `passes` has any. `only` picks which plan types to show, in that
 * order (the homepage shows the virtual address, then flex passes); with one there's no switch.
 */
export function Plans({ only, bookingOnThisSite = false, passes = [] }: { only?: PlanTab["key"] | PlanTab["key"][]; bookingOnThisSite?: boolean; passes?: PassPlan[] }) {
  const all = passes.length > 0 ? [flexTab(passes), ...tabs] : tabs;
  const keys = only === undefined ? null : Array.isArray(only) ? only : [only];
  const shown = keys ? keys.flatMap((key) => all.filter((item) => item.key === key)) : all;
  // The first plan type names the section, so links like /#virtual-address still land on it.
  const sectionId = keys ? shown[0]?.key : "plans";
  const [active, setActive] = useState(0);
  const tab = shown[active]!;

  return (
    <section id={sectionId} className="scroll-mt-20 bg-surface-muted">
      <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:px-8">
        <div data-reveal="" className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold leading-[1.15] text-foreground sm:text-[2.6rem]">{tab.title}</h2>
          <p className="mt-4 text-lg leading-relaxed text-muted">{tab.intro}</p>
        </div>

        {shown.length > 1 && (
          <div role="tablist" aria-label="Plan type" className="mx-auto mt-8 flex w-fit rounded-md border border-border bg-surface p-1">
            {shown.map((item, index) => (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={index === active}
                onClick={() => setActive(index)}
                className={cn(
                  "rounded-md px-5 py-2 text-sm font-semibold transition-colors",
                  index === active ? "bg-navy-900 text-white dark:bg-navy-700" : "text-muted hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        <div role={shown.length > 1 ? "tabpanel" : undefined} data-stagger="" className="mx-auto mt-10 flex max-w-5xl flex-wrap justify-center gap-5">
          {tab.plans.map((plan) => (
            <div
              key={plan.name}
              className={
                plan.featured
                  ? "relative flex w-full flex-col rounded-md bg-navy-950 p-7 text-white md:w-[calc((100%-2.5rem)/3)]"
                  : "flex w-full flex-col rounded-md border border-border bg-surface p-7 text-foreground md:w-[calc((100%-2.5rem)/3)]"
              }
            >
              {plan.featured && <span className="absolute right-5 top-5 rounded-md bg-brand-500 px-2 py-1 text-xs font-bold text-white">{tab.badge}</span>}
              <h3 className="text-lg font-bold">{plan.name}</h3>
              <p className="mt-4">
                <span className="font-display text-4xl font-bold">{formatNaira(plan.price)}</span>
                <span className={plan.featured ? "text-navy-200" : "text-muted"}>/{plan.period ?? "month"}</span>
              </p>
              <p className={cn("mt-1 font-semibold", plan.featured ? "text-brand-400" : "text-brand-600")}>{plan.note}</p>
              <ul className={cn("mt-6 flex-1 space-y-3 border-t pt-6 text-[15px]", plan.featured ? "border-white/10" : "border-border")}>
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 size-4 shrink-0 text-brand-500" strokeWidth={2.5} /> {feature}
                  </li>
                ))}
              </ul>
              <a href={plan.href ?? (tab.key === "membership" && bookingOnThisSite ? MEMBERSHIP_PAGE : tab.signUp)} className={buttonClasses({ variant: plan.featured ? "primary" : "outline", className: "mt-8 w-full" })}>
                Get {plan.name}
              </a>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
