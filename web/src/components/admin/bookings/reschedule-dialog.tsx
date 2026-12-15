"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { Private } from "@/components/ui/private";
import { rescheduleBooking } from "@/lib/actions/bookings";
import { BOOKING_TIMEZONE, formatWhen } from "@/lib/booking-format";
import type { Booking } from "@/lib/types";
import { cn } from "@/lib/utils";

const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: BOOKING_TIMEZONE });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: BOOKING_TIMEZONE });

/** Bookings that can still be moved: not started-and-checked-in, finished or cancelled. */
export function canReschedule(booking: Pick<Booking, "status">): boolean {
  return ["held", "pending_approval", "confirmed"].includes(booking.status);
}

/**
 * Moves a booking to another date or start time. The space, length, people and price stay the
 * same; the API checks the new time is free. Hourly and package bookings need a start time; day,
 * week and month bookings start when the space opens.
 */
export function RescheduleDialog({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const timed = booking.rate_unit === "hour" || booking.rate_unit === "package";
  const [date, setDate] = useState(dayKey.format(new Date(booking.starts_at)));
  const [time, setTime] = useState(clock.format(new Date(booking.starts_at)));
  const [notify, setNotify] = useState(true);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, startTransition] = useTransition();
  const close = () => ref.current?.close();

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await rescheduleBooking(booking.reference, { date, start_time: timed ? time : null, notify });
      if (result.ok) {
        toast.success(result.message);
        close();
      } else {
        setErrors(result.errors ?? {});
        if (result.message && !result.errors) toast.error(result.message);
      }
    });
  }

  const field = "h-10 w-full rounded-xl border border-border bg-surface px-3 text-sm text-foreground focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/15";
  const otherErrors = Object.entries(errors).filter(([key]) => key !== "date" && key !== "start_time").flatMap(([, messages]) => messages);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && close()}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-surface p-0 text-left text-foreground shadow-pop backdrop:bg-navy-950/50"
    >
      <form onSubmit={save}>
        <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-bold">
              Move <Private>{booking.customer?.name ?? "this"}</Private>&apos;s booking
            </h2>
            <p className="mt-0.5 text-sm text-muted">
              {booking.space_name} · now {formatWhen(booking)}
            </p>
          </div>
          <button type="button" onClick={close} className="rounded-lg p-1.5 text-muted hover:bg-surface-muted" aria-label="Close">
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5">
          <div className={cn("grid gap-3", timed && "sm:grid-cols-2")}>
            <label className="block space-y-1.5">
              <span className="text-sm font-semibold">New date</span>
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} required className={field} />
              {errors.date && <span className="block text-sm text-danger">{errors.date[0]}</span>}
            </label>
            {timed && (
              <label className="block space-y-1.5">
                <span className="text-sm font-semibold">Start time</span>
                <input type="time" value={time} step={900} onChange={(event) => setTime(event.target.value)} required className={field} />
                {errors.start_time && <span className="block text-sm text-danger">{errors.start_time[0]}</span>}
              </label>
            )}
          </div>
          <p className="text-sm text-muted">It keeps the same space, length, people and price. We check the new time is free first.</p>
          {otherErrors.length > 0 && <p className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{otherErrors[0]}</p>}
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" checked={notify} onChange={(event) => setNotify(event.target.checked)} className="mt-0.5 size-4 accent-brand-500" />
            <span>
              <span className="font-semibold">Email the customer the new time</span>
              <span className="block text-muted">With an updated calendar invite, and by SMS if that&apos;s switched on.</span>
            </span>
          </label>
        </div>

        <div className="flex justify-end gap-2 border-t border-border px-5 py-4">
          <Button variant="ghost" onClick={close} disabled={pending}>
            Cancel
          </Button>
          <Button type="submit" disabled={pending || !date || (timed && !time)}>
            {pending ? <DotLoader className="text-current" label="Moving" /> : "Move booking"}
          </Button>
        </div>
      </form>
    </dialog>
  );
}
