"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Ban, CalendarClock, LogIn, Mail, Square, UserX, X } from "lucide-react";
import { MessageCustomersDialog, type MessagePreset } from "@/components/admin/customers/message-customers-dialog";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { bulkBookingAction, messageBookingCustomers, type BulkBookingAction } from "@/lib/actions/bookings";
import type { Booking } from "@/lib/types";
import { canReschedule, RescheduleDialog } from "./reschedule-dialog";

/** Ready-written messages for the people behind a set of bookings. Each copy starts "Hi [first name],". */
const presets: MessagePreset[] = [
  {
    label: "Thank you for visiting",
    subject: "Thank you for visiting Reenite",
    message:
      "Thank you for visiting Reenite Spaces and using our space. We hope you had a great time and got plenty done.\n\nWe'd love to have you back. You can book your next visit any time on our website.",
  },
  {
    label: "Ask for feedback",
    subject: "How was your visit?",
    message: "Thanks for spending time with us at Reenite Spaces. How was your visit? Reply and tell us what you enjoyed and what we could do better. We read every message.",
  },
];

const refundChoices = [100, 75, 50, 25, 0];

type Dialog = "message" | "move" | "cancel" | null;

/**
 * The bar that appears once bookings are ticked: message the people who booked, move a booking,
 * or check in, mark no-shows, end sessions and cancel in one go. Bookings an action doesn't apply
 * to are skipped, and the message says which and why.
 */
export function BookingBulkBar({ bookings, onDone, onClear }: { bookings: Booking[]; onDone: () => void; onClear: () => void }) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState<BulkBookingAction | null>(null);
  const [pending, startTransition] = useTransition();
  const ids = bookings.map((booking) => booking.id);
  const count = bookings.length === 1 ? "1 booking" : `${bookings.length} bookings`;

  // One entry per person, however many of their bookings are ticked.
  const people = [...new Map(bookings.filter((booking) => booking.customer).map((booking) => [booking.customer!.id, booking.customer!])).values()];

  function run(action: BulkBookingAction, confirmText: string) {
    if (!window.confirm(confirmText)) return;
    setBusy(action);
    startTransition(async () => {
      const result = await bulkBookingAction(ids, action);
      setBusy(null);
      report(result, onDone);
    });
  }

  const loader = (action: BulkBookingAction, label: string) => busy === action && <DotLoader className="text-current" label={label} />;

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-brand-500/5 px-4 py-3 sm:px-5" role="toolbar" aria-label="Actions for selected bookings">
        <p className="mr-auto text-sm font-semibold text-foreground">{count} selected</p>
        <Button size="sm" variant="navy" onClick={() => setDialog("message")} disabled={pending || people.length === 0}>
          <Mail className="size-4" /> Message
        </Button>
        {bookings.length === 1 && canReschedule(bookings[0]) && (
          <Button size="sm" variant="outline" onClick={() => setDialog("move")} disabled={pending}>
            <CalendarClock className="size-4" /> Change date or time
          </Button>
        )}
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run("check_in", `Check in ${count}?`)}>
          {loader("check_in", "Checking in") || <><LogIn className="size-4" /> Check in</>}
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run("no_show", `Mark ${count} as no-shows? The space is released and nothing is refunded.`)}>
          {loader("no_show", "Marking") || <><UserX className="size-4" /> No-show</>}
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run("end", `End ${count} now? The rest of the time is freed and each customer gets a thank-you email.`)}>
          {loader("end", "Ending") || <><Square className="size-4" /> End session</>}
        </Button>
        <Button size="sm" variant="danger" disabled={pending} onClick={() => setDialog("cancel")}>
          {loader("cancel", "Cancelling") || <><Ban className="size-4" /> Cancel</>}
        </Button>
        <Button size="icon" variant="ghost" className="size-9" onClick={onClear} aria-label="Clear selection">
          <X className="size-4" />
        </Button>
      </div>

      {dialog === "message" && (
        <MessageCustomersDialog
          customers={people}
          presets={presets}
          send={(input) => messageBookingCustomers(ids, input)}
          onClose={(sent) => {
            setDialog(null);
            if (sent) onDone();
          }}
        />
      )}
      {dialog === "move" && (
        <RescheduleDialog
          booking={bookings[0]}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === "cancel" && (
        <BulkCancelDialog
          count={count}
          onClose={() => setDialog(null)}
          submit={(reason, refund) =>
            new Promise<void>((resolve) => {
              setBusy("cancel");
              startTransition(async () => {
                const result = await bulkBookingAction(ids, "cancel", { reason, refund_percent: refund });
                setBusy(null);
                report(result, onDone);
                resolve();
              });
            })
          }
        />
      )}
    </>
  );
}

function report(result: { ok?: boolean; message?: string; errors?: Record<string, string[]> }, onDone: () => void) {
  const message = result.message ?? Object.values(result.errors ?? {})[0]?.[0] ?? "That didn't work. Please try again.";
  if (result.ok) {
    // Long when some were skipped, so give people time to read which.
    toast.success(message, { duration: message.includes("skipped") ? 12000 : 4000 });
    onDone();
  } else {
    toast.error(message, { duration: 12000 });
  }
}

function BulkCancelDialog({ count, onClose, submit }: { count: string; onClose: () => void; submit: (reason: string, refund: number) => Promise<void> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [reason, setReason] = useState("");
  const [refund, setRefund] = useState(100);
  const [sending, setSending] = useState(false);
  const close = () => ref.current?.close();

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  async function cancel(event: React.FormEvent) {
    event.preventDefault();
    setSending(true);
    await submit(reason.trim(), refund);
    setSending(false);
    close();
  }

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && close()}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-surface p-0 text-left text-foreground shadow-pop backdrop:bg-navy-950/50"
    >
      <form onSubmit={cancel}>
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-bold">Cancel {count}</h2>
            <p className="mt-0.5 text-sm text-muted">Each customer is emailed. Bookings that have already started or finished are skipped.</p>
          </div>
          <button type="button" onClick={close} className="rounded-lg p-1.5 text-muted hover:bg-surface-muted" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>
        <div className="space-y-4 px-5 py-5">
          <label className="block space-y-1.5">
            <span className="text-sm font-semibold">Why are they being cancelled?</span>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              maxLength={500}
              required
              autoFocus
              className="w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm text-foreground focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15"
            />
            <span className="block text-xs text-muted">Customers see this in their email.</span>
          </label>
          <div className="space-y-2">
            <p className="text-sm font-semibold">Refund of what each paid</p>
            <div className="flex flex-wrap gap-2">
              {refundChoices.map((percent) => (
                <button
                  key={percent}
                  type="button"
                  onClick={() => setRefund(percent)}
                  className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${refund === percent ? "border-brand-500 bg-brand-500 text-white" : "border-border text-foreground"}`}
                >
                  {percent}%
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">Card payments are refunded automatically; bank transfers are refunded by hand from Finance.</p>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-border px-5 py-4">
          <Button variant="ghost" onClick={close} disabled={sending}>
            Back
          </Button>
          <Button type="submit" variant="danger" disabled={sending || !reason.trim()}>
            {sending ? <DotLoader className="text-current" label="Cancelling" /> : `Cancel ${count}`}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
