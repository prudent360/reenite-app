"use client";

import { Copy, Gift, MessageCircle, Share2 } from "lucide-react";
import { toast } from "sonner";
import type { ReferralPage } from "@/lib/types";
import { Badge, Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatDate, formatNaira } from "@/lib/utils";

type Referral = Extract<ReferralPage, { enabled: true }>;

export function ReferPanel({ referral }: { referral: Referral }) {
  const message = `I use Reenite for my business. Sign up with my link and get ${formatNaira(referral.friend_amount)} off your first purchase: ${referral.link}`;

  function copy(text: string, what: string) {
    navigator.clipboard.writeText(text).then(() => toast.success(`${what} copied.`));
  }

  async function share() {
    if (navigator.share) {
      await navigator.share({ title: "Reenite", text: message }).catch(() => undefined);
    } else {
      copy(message, "Message");
    }
  }

  return (
    <div className="max-w-4xl space-y-6">
      <Card className="overflow-hidden">
        <div className="bg-navy-900 p-6 text-white sm:p-8">
          <Gift className="size-8 text-brand-300" />
          <p className="mt-3 text-2xl font-extrabold">
            Give {formatNaira(referral.friend_amount)}, get {formatNaira(referral.referrer_amount)}
          </p>
          <p className="mt-1 text-white/75">
            Your friend gets {formatNaira(referral.friend_amount)} off their first purchase{referral.min_spend > 0 ? ` of ${formatNaira(referral.min_spend)} or more` : ""}. When they pay, you get {formatNaira(referral.referrer_amount)} off your next one.
          </p>
        </div>
        <div className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input readOnly value={referral.link} aria-label="Your referral link" className="h-11 flex-1 rounded-xl border border-border bg-surface-muted/50 px-3 font-mono text-sm text-foreground" onFocus={(event) => event.target.select()} />
            <Button onClick={() => copy(referral.link, "Link")}>
              <Copy className="size-4" /> Copy link
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(message)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3.5 text-sm font-semibold text-foreground hover:bg-surface-muted"
            >
              <MessageCircle className="size-4" /> Share on WhatsApp
            </a>
            <Button size="sm" variant="outline" onClick={share}>
              <Share2 className="size-4" /> Share
            </Button>
            <span className="self-center text-sm text-muted">
              Code: <span className="font-mono font-semibold text-foreground">{referral.code}</span>
            </span>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader title="Friends who joined" description={referral.earned > 0 ? `You've earned ${formatNaira(referral.earned)} so far.` : "Rewards arrive when they first pay."} />
          {referral.referred.length === 0 ? (
            <p className="p-5 text-sm text-muted sm:p-6">Nobody yet. Share your link to get started.</p>
          ) : (
            <ul className="divide-y divide-border">
              {referral.referred.map((friend, index) => (
                <li key={index} className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6">
                  <span className="text-sm">
                    <span className="font-semibold text-foreground">{friend.name}</span> <span className="text-muted">joined {formatDate(friend.joined_at)}</span>
                  </span>
                  {friend.rewarded ? <Badge tone="success">Rewarded</Badge> : <Badge>Not paid yet</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Your discount codes" description="Enter a code at checkout. Each works once, on your account only." />
          {referral.coupons.length === 0 ? (
            <p className="p-5 text-sm text-muted sm:p-6">Codes you earn appear here.</p>
          ) : (
            <ul className="divide-y divide-border">
              {referral.coupons.map((coupon) => (
                <li key={coupon.code} className="flex items-center justify-between gap-3 px-5 py-3 sm:px-6">
                  <div className="min-w-0">
                    <button type="button" onClick={() => copy(coupon.code, "Code")} className="font-mono text-sm font-semibold text-foreground hover:text-brand-600" disabled={coupon.status !== "available"}>
                      {coupon.code}
                    </button>
                    <p className="text-[13px] text-muted">
                      {formatNaira(coupon.amount)} off{coupon.min_spend ? ` ${formatNaira(coupon.min_spend)}+` : ""} · until {formatDate(coupon.expires_at)}
                    </p>
                  </div>
                  {coupon.status === "available" ? <Badge tone="success">Available</Badge> : coupon.status === "used" ? <Badge>Used</Badge> : <Badge tone="danger">Expired</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
