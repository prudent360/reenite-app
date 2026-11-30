import { MessageSquareQuote, Star } from "lucide-react";
import { getPublicReviews } from "@/lib/catalogue";
import { cn, formatDate } from "@/lib/utils";

export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} role="img" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star key={value} className={cn("size-4", value <= Math.round(rating) ? "fill-amber-400 text-amber-400" : "fill-transparent text-border")} aria-hidden />
      ))}
    </span>
  );
}

/** "What customers say": the average rating and the latest published reviews. Hidden until there are some. */
export async function PublicReviewsSection({ kind, slug, className }: { kind: "space" | "service"; slug: string; className?: string }) {
  const reviews = await getPublicReviews(kind, slug);
  if (!reviews || reviews.summary.count === 0 || reviews.summary.average === null) return null;

  return (
    <section className={cn("mt-16", className)} aria-labelledby="reviews-heading">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h2 id="reviews-heading" className="text-2xl font-semibold tracking-tight text-foreground">
          What customers say
        </h2>
        <p className="flex items-center gap-2 text-sm text-muted">
          <Stars rating={reviews.summary.average} />
          <span className="font-semibold text-foreground">{reviews.summary.average.toFixed(1)}</span> from {reviews.summary.count}{" "}
          {reviews.summary.count === 1 ? "review" : "reviews"}
        </p>
      </div>
      <ul className="mt-6 grid gap-4 md:grid-cols-2">
        {reviews.latest.map((review) => (
          <li key={review.id} className="rounded-2xl border border-border bg-surface p-5">
            <div className="flex items-center justify-between gap-3">
              <Stars rating={review.rating} />
              <span className="text-xs text-muted">{formatDate(review.created_at)}</span>
            </div>
            {review.comment && <p className="mt-3 leading-relaxed text-foreground">&ldquo;{review.comment}&rdquo;</p>}
            <p className="mt-3 text-sm font-semibold text-muted">{review.name}</p>
            {review.reply && (
              <div className="mt-3 flex gap-2 rounded-xl bg-surface-muted/60 p-3 text-sm text-muted">
                <MessageSquareQuote className="mt-0.5 size-4 shrink-0 text-brand-500" />
                <p>
                  <span className="font-semibold text-foreground">Reenite replied:</span> {review.reply}
                </p>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
