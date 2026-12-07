"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Eye, EyeOff, MessageSquareReply, Star } from "lucide-react";
import { toast } from "sonner";
import { updateReview } from "@/lib/actions/growth";
import type { AdminReview } from "@/lib/types";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { cn, formatDate } from "@/lib/utils";

type Meta = { current_page: number; last_page: number; total: number; average: number; count: number };

export function ReviewsAdmin({ reviews, meta, filters }: { reviews: AdminReview[]; meta: Meta; filters: Record<string, string> }) {
  const router = useRouter();

  function filter(key: string, value: string) {
    const next = { ...filters, [key]: value };
    delete next.page;
    if (!value) delete next[key];
    router.push(`/admin/reviews?${new URLSearchParams(next)}`);
  }

  const select = "h-9 rounded-lg border border-border bg-surface px-2 text-sm text-foreground";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-sm text-muted">
          <Star className="size-4 fill-amber-400 text-amber-400" />
          <span className="font-semibold text-foreground">{meta.count > 0 ? meta.average.toFixed(1) : "No ratings yet"}</span>
          {meta.count > 0 && `average from ${meta.count} ${meta.count === 1 ? "review" : "reviews"}`}
        </p>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Rating" value={filters.rating ?? ""} onChange={(event) => filter("rating", event.target.value)} className={select}>
            <option value="">All ratings</option>
            {[5, 4, 3, 2, 1].map((value) => (
              <option key={value} value={value}>
                {value} star{value === 1 ? "" : "s"}
              </option>
            ))}
          </select>
          <select aria-label="Status" value={filters.status ?? ""} onChange={(event) => filter("status", event.target.value)} className={select}>
            <option value="">Any status</option>
            <option value="published">On the website</option>
            <option value="hidden">Hidden</option>
            <option value="unreplied">Not replied to</option>
          </select>
          <select aria-label="About" value={filters.about ?? ""} onChange={(event) => filter("about", event.target.value)} className={select}>
            <option value="">Spaces and services</option>
            <option value="spaces">Spaces</option>
            <option value="services">Services</option>
          </select>
        </div>
      </div>

      {reviews.length === 0 ? (
        <Card className="p-8 text-center text-sm text-muted">No reviews match.</Card>
      ) : (
        <div className="space-y-3">
          {reviews.map((review) => (
            <ReviewRow key={review.id} review={review} />
          ))}
        </div>
      )}

      {meta.last_page > 1 && (
        <div className="flex justify-between text-sm">
          {meta.current_page > 1 ? <Link href={`/admin/reviews?${new URLSearchParams({ ...filters, page: String(meta.current_page - 1) })}`} className="font-semibold text-brand-600">Previous</Link> : <span />}
          {meta.current_page < meta.last_page && <Link href={`/admin/reviews?${new URLSearchParams({ ...filters, page: String(meta.current_page + 1) })}`} className="font-semibold text-brand-600">Next</Link>}
        </div>
      )}
    </div>
  );
}

function ReviewRow({ review: initial }: { review: AdminReview }) {
  const [review, setReview] = useState(initial);
  const [replying, setReplying] = useState(false);
  const [reply, setReply] = useState(initial.reply ?? "");
  const [pending, startTransition] = useTransition();

  function save(input: { is_published?: boolean; reply?: string | null }) {
    startTransition(async () => {
      const result = await updateReview(review.id, input);
      if (result.ok && result.data) {
        setReview(result.data);
        setReplying(false);
        toast.success(result.message);
      } else {
        toast.error(result.message ?? "Couldn't update the review.");
      }
    });
  }

  return (
    <Card className={cn("p-5", !review.is_published && "opacity-70")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex gap-0.5" role="img" aria-label={`${review.rating} out of 5 stars`}>
              {[1, 2, 3, 4, 5].map((value) => (
                <Star key={value} className={cn("size-4", value <= review.rating ? "fill-amber-400 text-amber-400" : "fill-transparent text-border")} aria-hidden />
              ))}
            </span>
            <span className="text-sm font-semibold text-foreground">{review.about.name}</span>
            <Badge>{review.about.kind === "space" ? "Space" : "Service"}</Badge>
            {!review.is_published && <Badge tone="warning">Hidden</Badge>}
          </div>
          <p className="mt-1 text-[13px] text-muted">
            <Link href={`/admin/customers/${review.customer.id}`} className="hover:text-brand-600" data-private>
              {review.customer.name}
            </Link>{" "}
            (shown as {review.customer.public_name}) · {review.source_reference} · {formatDate(review.created_at)}
          </p>
        </div>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => setReplying(!replying)} disabled={pending}>
            <MessageSquareReply className="size-4" /> {review.reply ? "Edit reply" : "Reply"}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => save({ is_published: !review.is_published })} disabled={pending}>
            {pending ? <DotLoader label="Saving" /> : review.is_published ? <><EyeOff className="size-4" /> Hide</> : <><Eye className="size-4" /> Show</>}
          </Button>
        </div>
      </div>
      {review.comment ? <p className="mt-3 text-foreground">&ldquo;{review.comment}&rdquo;</p> : <p className="mt-3 text-sm italic text-muted">No comment, just a rating.</p>}
      {review.reply && !replying && (
        <p className="mt-3 rounded-xl bg-surface-muted/60 p-3 text-sm text-muted">
          <span className="font-semibold text-foreground">Your reply:</span> {review.reply}
        </p>
      )}
      {replying && (
        <div className="mt-3 space-y-2">
          <textarea value={reply} onChange={(event) => setReply(event.target.value)} rows={3} maxLength={2000} aria-label="Reply" placeholder="Shown under the review on the website." className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm text-foreground focus:border-brand-500 focus:outline-none" />
          <div className="flex gap-2">
            <Button size="sm" onClick={() => save({ reply: reply.trim() || null })} disabled={pending}>
              {reply.trim() ? "Save reply" : "Remove reply"}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setReplying(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}
