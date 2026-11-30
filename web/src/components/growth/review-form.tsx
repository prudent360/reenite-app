"use client";

import { useState, useTransition } from "react";
import { CircleCheck, MessageSquareQuote, Star } from "lucide-react";
import { toast } from "sonner";
import { submitReview } from "@/lib/actions/growth";
import type { ReviewPrompt } from "@/lib/types";
import { Badge, Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { cn, formatDate } from "@/lib/utils";

const LABELS = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

export function ReviewList({ prompts, focus }: { prompts: ReviewPrompt[]; focus: string | null }) {
  return (
    <div className="max-w-3xl space-y-4">
      {prompts.map((prompt) => (
        <ReviewCard key={`${prompt.kind}:${prompt.reference}`} prompt={prompt} highlighted={focus === `${prompt.kind}:${prompt.reference}`} />
      ))}
    </div>
  );
}

function ReviewCard({ prompt, highlighted }: { prompt: ReviewPrompt; highlighted: boolean }) {
  const [rating, setRating] = useState(prompt.review?.rating ?? 0);
  const [hover, setHover] = useState(0);
  const [comment, setComment] = useState(prompt.review?.comment ?? "");
  const [editing, setEditing] = useState(!prompt.review);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const shown = hover || rating;

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await submitReview({ kind: prompt.kind, reference: prompt.reference, rating, comment });
      if (result.ok) {
        toast.success(result.message);
        setEditing(false);
        setError(null);
      } else {
        setError(result.errors?.rating?.[0] ?? result.errors?.comment?.[0] ?? result.message ?? "Couldn't save your review.");
      }
    });
  }

  return (
    <Card className={cn("p-5 sm:p-6", highlighted && "ring-2 ring-brand-500/40")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-foreground">{prompt.title}</p>
          <p className="text-sm text-muted">
            {prompt.subtitle} · {prompt.kind === "booking" ? "Ended" : "Completed"} {formatDate(prompt.finished_at)}
          </p>
        </div>
        {prompt.review && !editing && (
          <Badge tone="success">
            <CircleCheck className="size-3.5" /> Reviewed
          </Badge>
        )}
      </div>

      {editing ? (
        <form onSubmit={save} className="mt-4 space-y-3">
          <div className="flex items-center gap-3" onMouseLeave={() => setHover(0)}>
            <div className="flex gap-1" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={rating === value}
                  aria-label={`${value} star${value === 1 ? "" : "s"}: ${LABELS[value]}`}
                  onClick={() => setRating(value)}
                  onMouseEnter={() => setHover(value)}
                  className="rounded p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <Star className={cn("size-8 transition-colors", value <= shown ? "fill-amber-400 text-amber-400" : "fill-transparent text-border")} />
                </button>
              ))}
            </div>
            <span className="text-sm font-medium text-muted" aria-live="polite">
              {LABELS[shown]}
            </span>
          </div>
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={2000}
            rows={3}
            placeholder={prompt.kind === "booking" ? "What was good, and what could be better? (optional)" : "How was the service? (optional)"}
            aria-label="Your comments"
            className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-foreground focus:border-brand-500 focus:outline-none"
          />
          {error && <p className="text-sm text-danger">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" disabled={pending || rating === 0}>
              {pending ? <DotLoader className="text-current" label="Saving" /> : prompt.review ? "Update review" : "Submit review"}
            </Button>
            {prompt.review && (
              <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
      ) : (
        <div className="mt-3 space-y-2">
          <div className="flex items-center gap-3">
            <span className="inline-flex gap-0.5" role="img" aria-label={`${rating} out of 5 stars`}>
              {[1, 2, 3, 4, 5].map((value) => (
                <Star key={value} className={cn("size-5", value <= rating ? "fill-amber-400 text-amber-400" : "fill-transparent text-border")} aria-hidden />
              ))}
            </span>
            <button type="button" onClick={() => setEditing(true)} className="text-sm font-semibold text-brand-600 hover:underline">
              Edit
            </button>
          </div>
          {comment && <p className="text-sm text-foreground">&ldquo;{comment}&rdquo;</p>}
          {prompt.review && !prompt.review.is_published && <p className="text-[13px] text-muted">Not shown on the website.</p>}
          {prompt.review?.reply && (
            <div className="flex gap-2 rounded-xl bg-surface-muted/60 p-3 text-sm text-muted">
              <MessageSquareQuote className="mt-0.5 size-4 shrink-0 text-brand-500" />
              <p>
                <span className="font-semibold text-foreground">Reenite replied:</span> {prompt.review.reply}
              </p>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
