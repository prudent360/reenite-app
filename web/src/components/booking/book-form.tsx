"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, CalendarDays, Check, Clock, Gamepad2, Minus, Package, Plus, ShieldCheck, Ticket, TicketPercent, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardHeader } from "@/components/ui/card";
import { TextField, TextareaField } from "@/components/ui/form";
import { DotLoader } from "@/components/ui/loader";
import { WaitlistJoin } from "@/components/booking/waitlist-join";
import { FloorPlan, SeatLegend, seatState, usesFloorPlan, type SeatState } from "@/components/booking/floor-plan";
import { FlexPassOffer, passesFor } from "@/components/booking/flex-pass-offer";
import { PrivateOfficePlan } from "@/components/booking/private-office-plan";
import { createBooking, getAvailability, getQuote, getSeatMap, type BookingInput } from "@/lib/actions/bookings";
import { bookingToday, formatWhen, type BookingPreset } from "@/lib/booking-format";
import type { BookingQuote, DayAvailability, PassPlan, RateUnit, SeatMap, Space, User } from "@/lib/types";
import { cn, formatNaira } from "@/lib/utils";
import { formatMinutes, formatTime as formatClock, packageIncludes, rateUnits } from "@/lib/workspace";

const maxQuantity: Record<RateUnit, number> = { hour: 12, day: 14, week: 8, month: 12 };
const unitLabel: Record<RateUnit, string> = { hour: "hour", day: "day", week: "week", month: "month" };

/** Fields that belong to the Time step; an error on one sends the customer back there. */
/** "13:30" -> 810 */
const clockMinutes = (time: string) => {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const TIME_FIELDS = ["date", "start_time", "rate_unit", "quantity", "seats", "seat_ids", "addons"];

/**
 * Steps two and three of booking. "time": duration, date, start time, people and extras, priced
 * live (only free start times are offered). "details": who's booking, then hold and pay.
 * The summary on the side stays put across both, and state survives moving between them.
 */
export function BookForm({
  space,
  user,
  step,
  onNext,
  onBack,
  inDashboard = false,
  preset,
  passPlans = [],
}: {
  space: Space;
  user: User | null;
  step: "time" | "details";
  onNext: () => void;
  onBack: () => void;
  /** Signed-in customers book inside their dashboard and land on its booking page. */
  inDashboard?: boolean;
  /** Starting values from a link ("Need more time?", "finish your booking"). */
  preset?: BookingPreset;
  /** Pass plans on sale, so people who'd save with one are offered it. */
  passPlans?: PassPlan[];
}) {
  const router = useRouter();
  const shared = space.type?.booking_mode === "shared";
  // Spaces with packages (e.g. the podcast studio) are booked by package: one session of a set length.
  const packages = (space.packages ?? []).filter((item) => item.is_active);
  const byPackage = packages.length > 0;
  // Games spaces (the PS5) are booked by the hour at the chosen game's price.
  const games = byPackage ? [] : (space.games ?? []).filter((item) => item.is_active);
  const byGame = games.length > 0;
  // A game chosen on the homepage (?game=) is selected; otherwise the first.
  const [gameId, setGameId] = useState<number | null>(games.find((item) => item.id === preset?.game_id)?.id ?? games[0]?.id ?? null);
  const chosenGame = games.find((item) => item.id === gameId) ?? null;
  const rates = byGame
    ? [{ unit: "hour" as RateUnit, price: (chosenGame ?? games[0]).price, is_active: true }]
    : (space.rates ?? []).filter((rate) => rate.is_active);

  const [unit, setUnit] = useState<RateUnit>(() => (preset?.rate_unit && rates.some((rate) => rate.unit === preset.rate_unit) ? preset.rate_unit : (rates[0]?.unit ?? "hour")));
  const [quantity, setQuantity] = useState(() => preset?.quantity ?? (unit === "hour" ? Math.max(1, Math.round(space.min_duration_minutes / 60)) : 1));
  const [seats, setSeats] = useState(1);
  const [date, setDate] = useState(() => (preset?.date && preset.date >= bookingToday() ? preset.date : bookingToday()));
  const [startTime, setStartTime] = useState<string | null>(preset?.start_time ?? null);
  const [addons, setAddons] = useState<Record<number, number>>({});
  const [usePass, setUsePass] = useState(false);
  const [packageId, setPackageId] = useState<number | null>(packages[0]?.id ?? null);
  const chosenPackage = packages.find((item) => item.id === packageId) ?? null;
  // Hot desks with named seats: "any free seat" unless the customer picks.
  const [seatMode, setSeatMode] = useState<"any" | "choose">("any");
  const [pickedSeats, setPickedSeats] = useState<number[]>([]);
  const [seatMap, setSeatMap] = useState<SeatMap | null>(null);
  const [loadingSeats, startSeats] = useTransition();
  const [details, setDetails] = useState({ name: "", email: "", phone: "", notes: "" });
  // The discount code being typed, and the one sent with the quote once the customer presses Apply.
  const [codeText, setCodeText] = useState("");
  const [couponCode, setCouponCode] = useState<string | null>(null);

  const [day, setDay] = useState<DayAvailability | null>(null);
  const [loadingDay, startDay] = useTransition();
  const [quote, setQuote] = useState<BookingQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [pricing, startPricing] = useTransition();
  const [submitting, startSubmit] = useTransition();
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [formError, setFormError] = useState<string | null>(null);

  // Free start times for the chosen day (for longer bookings, the first day).
  useEffect(() => {
    startDay(async () => {
      const result = await getAvailability(space.slug, date, seats);
      setDay(result.ok ? (result.data ?? null) : null);
    });
  }, [unit, date, seats, space.slug]);

  // Packages pick a start time like hourly bookings, and last the package's length.
  const hourly = byPackage || unit === "hour";
  const durationMinutes = byPackage ? (chosenPackage?.duration_minutes ?? 60) : quantity * 60;
  const shownDay = day;
  // Hourly: long enough for the hours chosen. Daily and longer: free from then until closing on the first day.
  const starts = useMemo(() => {
    const all = shownDay?.starts ?? [];
    if (hourly) return all.filter((start) => start.max_minutes >= durationMinutes);
    const closes = shownDay?.closes ? clockMinutes(shownDay.closes) : null;
    return closes === null ? [] : all.filter((start) => clockMinutes(start.time) + start.max_minutes >= closes);
  }, [shownDay, durationMinutes, hourly]);
  // A time picked earlier stops counting once it no longer fits the duration or the day.
  // Daily and longer bookings start at the earliest free time until the customer picks another.
  const chosenStart = startTime && starts.some((start) => start.time === startTime) ? startTime : hourly ? null : (starts[0]?.time ?? null);
  const needsStart = !chosenStart;

  // The seat map for the chosen time, once the time is complete.
  useEffect(() => {
    if (!shared || needsStart || byPackage) {
      return;
    }
    startSeats(async () => {
      const result = await getSeatMap(space.slug, { date, start_time: chosenStart, rate_unit: unit, quantity });
      setSeatMap(result.ok ? (result.data ?? null) : null);
    });
  }, [shared, needsStart, byPackage, space.slug, date, chosenStart, unit, quantity]);

  const shownSeatMap = shared && !needsStart ? seatMap : null;
  const hasSeats = (shownSeatMap?.seats.length ?? 0) > 0;
  // Picks stop counting once that seat is taken for the new time, or there are more picks than people.
  const validPicks = useMemo(
    () => pickedSeats.filter((id) => shownSeatMap?.seats.some((seat) => seat.id === id && seat.available)).slice(0, seats),
    [pickedSeats, shownSeatMap, seats],
  );
  const choosing = hasSeats && seatMode === "choose";
  const seatsMissing = choosing ? seats - validPicks.length : 0;

  const input: BookingInput = useMemo(
    () => ({
      space: space.slug,
      date,
      start_time: chosenStart,
      rate_unit: byPackage ? "package" : unit,
      quantity: byPackage ? 1 : quantity,
      package_id: byPackage ? packageId : null,
      game_id: byGame ? gameId : null,
      seats,
      seat_ids: choosing && seatsMissing === 0 ? validPicks : [],
      addons: Object.entries(addons).filter(([, count]) => count > 0).map(([id, count]) => ({ id: Number(id), quantity: count })),
      use_pass: usePass,
      coupon_code: couponCode,
    }),
    [space.slug, date, unit, byPackage, packageId, byGame, gameId, chosenStart, quantity, seats, choosing, seatsMissing, validPicks, addons, usePass, couponCode],
  );

  // Live price whenever the booking changes and is complete enough to price.
  useEffect(() => {
    if (needsStart) {
      return;
    }
    const timer = setTimeout(() => {
      startPricing(async () => {
        const result = await getQuote(input);
        if (result.ok && result.data) {
          setQuote(result.data);
          setQuoteError(null);
          if (!result.data.eligible_pass) setUsePass(false);
        } else {
          setQuote(null);
          setQuoteError(Object.values(result.errors ?? {})[0]?.[0] ?? result.message ?? "We couldn't price this booking.");
        }
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [input, needsStart]);

  const shownQuote = needsStart ? null : quote;
  const shownQuoteError = needsStart ? null : quoteError;

  function submit() {
    setErrors({});
    setFormError(null);
    startSubmit(async () => {
      // Only a code the quote accepted goes with the booking.
      const result = await createBooking({ ...input, coupon_code: shownQuote?.coupon?.code ?? null, notes: details.notes, ...(user ? {} : { name: details.name, email: details.email, phone: details.phone }) });
      if (result.ok && result.data) {
        router.push(inDashboard ? `/dashboard/workspace/${result.data.reference}` : `/bookings/${result.data.reference}?${new URLSearchParams({ token: result.data.token })}`);
        return;
      }
      setErrors(result.errors ?? {});
      setFormError(result.message ?? (result.errors ? null : "We couldn't hold this booking. Please try again."));
      // The time was taken or no longer fits: go back to that step, where the error shows.
      if (Object.keys(result.errors ?? {}).some((field) => TIME_FIELDS.includes(field))) onBack();
    });
  }

  const quantityChoices = Array.from({ length: maxQuantity[unit] }, (_, index) => index + 1).filter((count) => {
    if (unit !== "hour") return true;
    const minutes = count * 60;
    return minutes >= space.min_duration_minutes && (!space.max_duration_minutes || minutes <= space.max_duration_minutes);
  });
  const ready = shownQuote !== null && !pricing && seatsMissing === 0;
  const seatLabels = (shownSeatMap?.seats ?? []).filter((seat) => validPicks.includes(seat.id)).map((seat) => seat.label);
  const fieldError = (key: string) => errors[key]?.[0];

  const holdLabel = shownQuote?.requires_approval
    ? "Request this booking"
    : shownQuote && shownQuote.total_due === 0
      ? "Confirm booking"
      : `Hold and pay ${shownQuote ? formatNaira(shownQuote.total_due) : ""}`;
  const couponError = (shownQuote?.coupon_error ?? null) || fieldError("coupon_code") || null;

  function applyCode() {
    const code = codeText.trim().toUpperCase();
    if (!code) return;
    setErrors(({ coupon_code: _dropped, ...rest }) => rest);
    setCouponCode(code);
  }

  function removeCode() {
    setCouponCode(null);
    setCodeText("");
    setErrors(({ coupon_code: _dropped, ...rest }) => rest);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="space-y-6">{step === "time" ? timeStep() : detailsStep()}</div>

      <div className="lg:sticky lg:top-24">
        <Card>
          <CardHeader title="Your booking" description={space.name} />
          <div className="space-y-4 p-5 sm:p-6">
            {shownQuote && (
              <dl className="space-y-1.5 text-sm">
                {chosenGame && (
                  <div className="flex items-center gap-2 text-foreground">
                    <Gamepad2 className="size-4 text-muted" />
                    <dt className="sr-only">Game</dt>
                    <dd>{chosenGame.name}</dd>
                  </div>
                )}
                {chosenPackage && (
                  <div className="flex items-center gap-2 text-foreground">
                    <Package className="size-4 text-muted" />
                    <dt className="sr-only">Package</dt>
                    <dd>
                      {chosenPackage.name} package · {chosenPackage.duration_label}
                    </dd>
                  </div>
                )}
                <div className="flex items-center gap-2 text-foreground">
                  <Clock className="size-4 text-muted" />
                  <dt className="sr-only">When</dt>
                  <dd>{formatWhen(shownQuote)}</dd>
                </div>
                <div className="flex items-center gap-2 text-foreground">
                  <Users className="size-4 text-muted" />
                  <dt className="sr-only">People</dt>
                  <dd>
                    {seats} {seats === 1 ? "person" : "people"}
                    {hasSeats && <span className="text-muted"> · {choosing && seatLabels.length > 0 ? seatLabels.join(", ") : "any free seat"}</span>}
                  </dd>
                </div>
              </dl>
            )}
            {shownQuoteError && (
              <Alert tone="warning" icon={AlertCircle}>
                {shownQuoteError}
              </Alert>
            )}
            {!shownQuote && !shownQuoteError && <p className="text-sm text-muted">{needsStart ? "Choose a start time to see the price." : "Working out the price…"}</p>}

            {shownQuote && (
              <div className={cn("space-y-2 border-t border-border pt-4 transition-opacity", pricing && "opacity-60")}>
                {shownQuote.lines.map((line) => (
                  <div key={line.label} className="flex justify-between gap-4 text-sm">
                    <span className="text-muted">{line.label}</span>
                    <span className={cn("font-medium tabular-nums", line.amount < 0 ? "text-success" : "text-foreground")}>
                      {line.amount < 0 ? `-${formatNaira(-line.amount)}` : formatNaira(line.amount)}
                    </span>
                  </div>
                ))}
                {shownQuote.coupon && (
                  <div className="flex justify-between gap-4 text-sm">
                    <span className="text-muted">
                      Code <span className="font-mono font-semibold text-foreground">{shownQuote.coupon.code}</span> ({shownQuote.coupon.label})
                    </span>
                    <span className="font-medium tabular-nums text-success">-{formatNaira(shownQuote.coupon.discount)}</span>
                  </div>
                )}
                <div className="flex items-baseline justify-between border-t border-border pt-3">
                  <span className="font-semibold text-foreground">Total</span>
                  <span className="text-right">
                    {shownQuote.coupon && <span className="mr-2 text-sm text-muted line-through">{formatNaira(shownQuote.total)}</span>}
                    <span className="text-2xl font-bold text-foreground">{formatNaira(shownQuote.total_due)}</span>
                  </span>
                </div>
              </div>
            )}

            {shownQuote && shownQuote.total > 0 && couponBox()}

            {shownQuote?.eligible_pass && (
              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3">
                <input type="checkbox" checked={usePass} onChange={(event) => setUsePass(event.target.checked)} className="mt-1 size-4 accent-brand-500" />
                <span className="text-sm">
                  <span className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Ticket className="size-4 text-brand-500" /> Use my {shownQuote.eligible_pass.name} pass
                  </span>
                  <span className="text-muted">
                    Uses {shownQuote.eligible_pass.credits_needed} of your {shownQuote.eligible_pass.credits_left} credits left.
                  </span>
                </span>
              </label>
            )}

            {space.cancellation_policy && space.cancellation_policy.summary.length > 0 && (
              <div className="rounded-xl bg-surface-muted p-3 text-xs leading-relaxed text-muted">
                <p className="font-semibold text-foreground">Cancellation</p>
                {space.cancellation_policy.summary.map((line) => (
                  <p key={line}>{line}</p>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );

  /** "Discount code", always open so customers see it before they confirm. */
  function couponBox() {
    if (shownQuote?.requires_approval) {
      return (
        <p className="flex items-start gap-2 rounded-xl bg-surface-muted p-3 text-[13px] text-muted">
          <TicketPercent className="mt-0.5 size-4 shrink-0" /> Have a discount code? Add it when you pay, once we&apos;ve approved the booking.
        </p>
      );
    }
    if (shownQuote?.coupon) {
      return (
        <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success-soft px-3 py-2.5 text-sm">
          <TicketPercent className="size-5 shrink-0 text-success" />
          <p className="min-w-0 flex-1 text-foreground">
            <span className="font-mono font-semibold">{shownQuote.coupon.code}</span> applied: <span className="font-semibold">-{formatNaira(shownQuote.coupon.discount)}</span>
          </p>
          <Button variant="ghost" size="sm" onClick={removeCode} disabled={pricing}>
            <X className="size-4" /> Remove
          </Button>
        </div>
      );
    }
    return (
      <div className="space-y-1.5">
        <label htmlFor="booking-coupon" className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          <TicketPercent className="size-4 text-brand-500" /> Discount code
        </label>
        <div className="flex gap-2">
          <input
            id="booking-coupon"
            value={codeText}
            onChange={(event) => setCodeText(event.target.value.toUpperCase())}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                applyCode();
              }
            }}
            placeholder="Have a code? Enter it here"
            autoComplete="off"
            maxLength={40}
            aria-invalid={couponError ? true : undefined}
            aria-describedby={couponError ? "booking-coupon-error" : undefined}
            className="h-11 min-w-0 flex-1 rounded-xl border border-border bg-surface px-3 font-mono uppercase tracking-wider text-foreground placeholder:font-sans placeholder:normal-case placeholder:tracking-normal focus:border-brand-500 focus:outline-none"
          />
          <Button variant="outline" onClick={applyCode} disabled={!codeText.trim() || (pricing && couponCode !== null)}>
            {pricing && couponCode !== null ? <DotLoader className="text-current" label="Checking code" /> : "Apply"}
          </Button>
        </div>
        {couponError && (
          <p id="booking-coupon-error" className="text-[13px] text-danger">
            {couponError}
          </p>
        )}
      </div>
    );
  }

  function timeStep() {
    return (
      <>
        {byGame && gameCard()}
        {byPackage ? packageCard() : durationCard()}

        <Card>
          <CardHeader
            title={hourly ? "Start time" : "Arrival time"}
            description={
              shownDay && !shownDay.closed && shownDay.opens && shownDay.closes
                ? hourly
                  ? `Open ${formatClock(shownDay.opens)} to ${formatClock(shownDay.closes)}.`
                  : unit === "day"
                    ? `When you'll arrive on the first day. Open ${formatClock(shownDay.opens)} to ${formatClock(shownDay.closes)}; your last day ends at closing.`
                    : `When you'll arrive on the first day. It runs to the same time ${quantity} ${unitLabel[unit]}${quantity === 1 ? "" : "s"} later.`
                : undefined
            }
          />
          <div className="p-5 sm:p-6">
            {loadingDay ? (
              <DotLoader label="Checking free times" />
            ) : shownDay?.closed ? (
              <p className="text-sm text-muted">{shownDay.reason ?? "Closed that day."} Please choose another date.</p>
            ) : starts.length === 0 ? (
              <>
                <p className="text-sm text-muted">
                  {hourly ? `No free ${formatMinutes(durationMinutes)} slots that day. ${byPackage ? "Try a shorter package" : "Try a shorter booking"} or another date.` : "It isn't free for the rest of that day. Please choose another start date."}
                </p>
                {hourly && shownDay?.opens && shownDay.closes && (
                  <WaitlistJoin spaceSlug={space.slug} date={date} opens={shownDay.opens} closes={shownDay.closes} seats={seats} durationMinutes={durationMinutes} signedIn={inDashboard} />
                )}
              </>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6" role="radiogroup" aria-label="Start time">
                {starts.map((start) => (
                  <button
                    key={start.time}
                    type="button"
                    role="radio"
                    aria-checked={chosenStart === start.time}
                    onClick={() => setStartTime(start.time)}
                    className={cn(
                      "rounded-xl border px-3 py-2.5 text-sm font-semibold tabular-nums transition",
                      chosenStart === start.time ? "border-brand-500 bg-brand-500 text-white" : "border-border bg-surface text-foreground hover:border-brand-500",
                    )}
                  >
                    {formatClock(start.time)}
                  </button>
                ))}
              </div>
            )}
            {hourly && starts.length > 0 && !loadingDay && shownDay?.opens && shownDay.closes && (
              <WaitlistJoin key={date} compact spaceSlug={space.slug} date={date} opens={shownDay.opens} closes={shownDay.closes} seats={seats} durationMinutes={durationMinutes} signedIn={inDashboard} />
            )}
            {fieldError("start_time") && <p className="mt-3 text-[13px] text-danger">{fieldError("start_time")}</p>}
          </div>
        </Card>

        {shared && (loadingSeats || hasSeats) && seatPicker()}
        {!shared && space.layout === "private_office" && officePlan()}

        {(space.addons ?? []).length > 0 && (
          <Card>
            <CardHeader title="Extras" description="Optional. Charged with your booking." />
            <ul className="divide-y divide-border">
              {(space.addons ?? []).map((addon) => {
                const count = addons[addon.id] ?? 0;
                return (
                  <li key={addon.id} className="flex items-center justify-between gap-4 px-5 py-4 sm:px-6">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{addon.name}</p>
                      <p className="text-sm text-muted">
                        {formatNaira(addon.price)} {addon.charge_type === "per_hour" ? "per hour" : addon.charge_type === "per_person" ? "per person" : "per booking"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="icon" aria-label={`Remove ${addon.name}`} disabled={count === 0} onClick={() => setAddons((value) => ({ ...value, [addon.id]: Math.max(0, count - 1) }))}>
                        <Minus className="size-4" />
                      </Button>
                      <span className="w-5 text-center font-semibold tabular-nums">{count}</span>
                      <Button
                        variant="outline"
                        size="icon"
                        aria-label={`Add ${addon.name}`}
                        disabled={addon.max_quantity > 0 && count >= addon.max_quantity}
                        onClick={() => setAddons((value) => ({ ...value, [addon.id]: count + 1 }))}
                      >
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}

        <div className="flex items-center justify-between gap-3">
          <Button variant="outline" onClick={onBack}>
            <ArrowLeft className="size-4" /> Back
          </Button>
          <Button size="lg" disabled={!ready} onClick={onNext}>
            Continue <ArrowRight className="size-4" />
          </Button>
        </div>
      </>
    );
  }

  /** "How long?": the space's rates, the start date and how many. */
  function durationCard() {
    return (
      <Card>
        <CardHeader title="How long?" description={shared ? "Priced per person." : "You'll have the whole space."} />
        <div className="space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Book by">
            {rates.map((rate) => (
              <button
                key={rate.unit}
                type="button"
                role="radio"
                aria-checked={unit === rate.unit}
                onClick={() => {
                  setUnit(rate.unit);
                  setQuantity(rate.unit === "hour" ? Math.max(1, Math.round(space.min_duration_minutes / 60)) : 1);
                  setUsePass(false);
                }}
                className={cn(
                  "rounded-full border px-4 py-2 text-sm font-semibold transition",
                  unit === rate.unit ? "border-navy-900 bg-navy-900 text-white dark:border-navy-700 dark:bg-navy-700" : "border-border bg-surface text-foreground hover:border-navy-200",
                )}
              >
                {rateUnits.find((item) => item.unit === rate.unit)?.label} · {formatNaira(rate.price)}
              </button>
            ))}
          </div>

          {/* Already holding a pass for this? The summary offers to use it instead. */}
          {!shownQuote?.eligible_pass && !byGame && <FlexPassOffer plans={passesFor(passPlans, space)} signedIn={user !== null} />}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <CalendarDays className="size-4 text-muted" /> {hourly ? "Date" : "Starting"}
              </span>
              <input
                type="date"
                value={date}
                min={bookingToday()}
                onChange={(event) => event.target.value && setDate(event.target.value)}
                className="h-11 w-full rounded-xl border border-border bg-surface px-3 text-foreground focus:border-brand-500 focus:outline-none"
              />
            </label>
            <label className="space-y-1.5">
              <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <Clock className="size-4 text-muted" /> Number of {unitLabel[unit]}s
              </span>
              <select
                value={quantity}
                onChange={(event) => setQuantity(Number(event.target.value))}
                className="h-11 w-full rounded-xl border border-border bg-surface px-3 text-foreground focus:border-brand-500 focus:outline-none"
              >
                {quantityChoices.map((count) => (
                  <option key={count} value={count}>
                    {count} {unitLabel[unit]}
                    {count === 1 ? "" : "s"}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {peopleField()}
        </div>
      </Card>
    );
  }

  /** Games spaces (the PS5): pick what to play; each game has its own price per hour. */
  function gameCard() {
    return (
      <Card>
        <CardHeader title="Choose a game" description="Each game has its own price per hour." />
        <div className="space-y-3 p-5 sm:p-6">
          <div className="grid gap-2.5 sm:grid-cols-2" role="radiogroup" aria-label="Game">
            {games.map((item) => {
              const selected = item.id === gameId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setGameId(item.id)}
                  className={cn("flex items-start gap-3 rounded-xl border p-3.5 text-left transition", selected ? "border-brand-500 ring-1 ring-brand-500" : "border-border hover:border-navy-200")}
                >
                  <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg", selected ? "bg-brand-500 text-white" : "bg-surface-muted text-muted")}>
                    <Gamepad2 className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="font-semibold text-foreground">{item.name}</span>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-foreground">
                        {formatNaira(item.price)}
                        <span className="font-normal text-muted">/hr</span>
                      </span>
                    </span>
                    {item.description && <span className="mt-0.5 block text-[13px] text-muted">{item.description}</span>}
                  </span>
                </button>
              );
            })}
          </div>
          {fieldError("game_id") && <p className="text-[13px] text-danger">{fieldError("game_id")}</p>}
        </div>
      </Card>
    );
  }

  /** Spaces booked by package: each package is one session of a set length at a set price. */
  function packageCard() {
    return (
      <Card>
        <CardHeader title="Choose a package" description="Each package is one session at a set price." />
        <div className="space-y-5 p-5 sm:p-6">
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Package">
            {packages.map((item) => {
              const includes = packageIncludes(space.package_features ?? [], item);
              const selected = item.id === packageId;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setPackageId(item.id)}
                  className={cn("flex flex-col rounded-xl border p-4 text-left transition", selected ? "border-brand-500 ring-1 ring-brand-500" : "border-border hover:border-navy-200")}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold text-foreground">{item.name}</span>
                    <span className="font-bold tabular-nums text-foreground">{formatNaira(item.price)}</span>
                  </span>
                  <span className="text-xs text-muted">{item.duration_label}</span>
                  {item.description && <span className="mt-1.5 text-[13px] text-muted">{item.description}</span>}
                  {includes.length > 0 && (
                    <ul className="mt-3 space-y-1">
                      {includes.map((line) => (
                        <li key={line} className="flex items-start gap-1.5 text-[13px] text-foreground">
                          <Check className="mt-0.5 size-3.5 shrink-0 text-brand-500" strokeWidth={2.5} /> {line}
                        </li>
                      ))}
                    </ul>
                  )}
                </button>
              );
            })}
          </div>
          {fieldError("package_id") && <p className="text-[13px] text-danger">{fieldError("package_id")}</p>}

          <label className="block space-y-1.5 sm:max-w-xs">
            <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
              <CalendarDays className="size-4 text-muted" /> Date
            </span>
              <input
                type="date"
                value={date}
                min={bookingToday()}
                onChange={(event) => event.target.value && setDate(event.target.value)}
                className="h-11 w-full rounded-xl border border-border bg-surface px-3 text-foreground focus:border-brand-500 focus:outline-none"
              />
          </label>

          {peopleField()}
        </div>
      </Card>
    );
  }

  function peopleField() {
    return (
      <>
        <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
          <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Users className="size-4 text-muted" /> Number of people
            </p>
            <p className="text-xs text-muted">Up to {space.capacity}</p>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="icon" aria-label="Fewer people" disabled={seats <= 1} onClick={() => setSeats((value) => Math.max(1, value - 1))}>
              <Minus className="size-4" />
            </Button>
            <span className="w-6 text-center text-lg font-bold tabular-nums text-foreground" aria-live="polite">
              {seats}
            </span>
            <Button variant="outline" size="icon" aria-label="More people" disabled={seats >= space.capacity} onClick={() => setSeats((value) => Math.min(space.capacity, value + 1))}>
              <Plus className="size-4" />
            </Button>
          </div>
        </div>
        {fieldError("seats") && <p className="text-[13px] text-danger">{fieldError("seats")}</p>}
      </>
    );
  }

  /** The private office drawing: booked as a whole room, so it shows whether it's free at the chosen time. */
  function officePlan() {
    const fullyBooked = !loadingDay && (Boolean(shownDay?.closed) || starts.length === 0);
    const state: SeatState = fullyBooked ? "booked" : chosenStart ? "selected" : "available";
    const caption = fullyBooked
      ? "Not free for this booking that day. Try another date or a shorter booking."
      : chosenStart
        ? `The whole office is yours from ${formatClock(chosenStart)}: the desk, the chair and a door that closes.`
        : "Free that day. Choose a start time to make it yours.";

    return (
      <Card>
        <CardHeader title="Your office" description="You book the whole room, so there's no seat to pick." />
        <div className="flex flex-col items-center gap-4 p-5 sm:flex-row sm:items-center sm:gap-8 sm:p-6">
          <PrivateOfficePlan state={state} label={space.name} className="max-w-[220px] shrink-0" />
          <div className="space-y-3">
            <p className="text-sm text-foreground">{caption}</p>
            <SeatLegend picking wholeRoom />
          </div>
        </div>
      </Card>
    );
  }

  function seatPicker() {
    const zones = Array.from(new Set((shownSeatMap?.seats ?? []).map((seat) => seat.zone ?? "")));
    // Seats named like the seating plan (A01 to C06) are shown on a drawing of the room.
    const floorPlan = usesFloorPlan(shownSeatMap?.seats ?? []);
    const heldForYou = (shownSeatMap?.seats ?? []).filter((seat) => seat.held_for_you).map((seat) => seat.label);
    const toggle = (id: number) =>
      setPickedSeats(() => {
        if (validPicks.includes(id)) return validPicks.filter((picked) => picked !== id);
        // One seat per person: with the limit reached, the newest pick replaces the oldest.
        return [...validPicks, id].slice(-seats);
      });

    return (
      <Card>
        <CardHeader title="Seat" description={shownSeatMap?.free != null ? `${shownSeatMap.free} of ${shownSeatMap.seats.length} free at that time.` : undefined} />
        <div className="space-y-4 p-5 sm:p-6">
          {loadingSeats && !hasSeats ? (
            <DotLoader label="Checking free seats" />
          ) : (
            <>
              <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Seat">
                {(
                  [
                    { mode: "any", title: "Any free seat", body: "We'll give you one when you book." },
                    { mode: "choose", title: seats === 1 ? "Choose my seat" : "Choose our seats", body: "Pick from the free seats below." },
                  ] as const
                ).map((option) => (
                  <button
                    key={option.mode}
                    type="button"
                    role="radio"
                    aria-checked={seatMode === option.mode}
                    onClick={() => setSeatMode(option.mode)}
                    className={cn(
                      "rounded-xl border p-3 text-left transition",
                      seatMode === option.mode ? "border-brand-500 ring-1 ring-brand-500" : "border-border hover:border-navy-200",
                    )}
                  >
                    <span className="block text-sm font-semibold text-foreground">{option.title}</span>
                    <span className="block text-xs text-muted">{option.body}</span>
                  </button>
                ))}
              </div>

              {heldForYou.length > 0 && (
                <p className="rounded-xl bg-success-soft px-3 py-2 text-[13px] text-success">
                  {heldForYou.join(", ")} {heldForYou.length === 1 ? "is" : "are"} reserved for you. With &ldquo;Any free seat&rdquo; you&apos;ll get {heldForYou.length === 1 ? "it" : "them"} first.
                </p>
              )}
              {choosing && (
                <div className={cn("space-y-4 transition-opacity", loadingSeats && "opacity-60")}>
                  {floorPlan ? (
                    <FloorPlan seats={shownSeatMap?.seats ?? []} picked={validPicks} onToggle={toggle} />
                  ) : (
                    <>
                      {zones.map((zone) => (
                        <div key={zone || "seats"}>
                          {zones.length > 1 && <p className="mb-2 text-xs font-semibold text-muted">{zone || "Other seats"}</p>}
                          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                            {(shownSeatMap?.seats ?? [])
                              .filter((seat) => (seat.zone ?? "") === zone)
                              .map((seat) => {
                                const picked = validPicks.includes(seat.id);
                                return (
                                  <button
                                    key={seat.id}
                                    type="button"
                                    aria-pressed={picked}
                                    disabled={!seat.available}
                                    onClick={() => toggle(seat.id)}
                                    className={cn(
                                      "rounded-xl border px-2 py-2.5 text-sm font-semibold text-white transition",
                                      {
                                        available: "border-[#24456b] bg-[#2f5480] hover:brightness-110",
                                        selected: "border-[#3f8a58] bg-[#4f9e68]",
                                        booked: "cursor-not-allowed border-[#b9b9b9] bg-[#cbcbcb] text-[#6b6b6b]",
                                        reserved: "cursor-not-allowed border-[#cf9443] bg-[#e2a853]",
                                        unused: "cursor-not-allowed bg-surface-muted text-muted",
                                      }[seatState(seat, picked)],
                                    )}
                                  >
                                    {seat.label}
                                    <span className="sr-only">{picked ? ", chosen" : seat.available ? ", free" : seat.status === "booked" ? ", booked" : ", reserved"}</span>
                                  </button>
                                );
                              })}
                          </div>
                        </div>
                      ))}
                      <SeatLegend />
                    </>
                  )}
                  <p className={cn("text-[13px]", seatsMissing > 0 ? "text-muted" : "text-success")}>
                    {seatsMissing > 0
                      ? `Choose ${seatsMissing} more ${seatsMissing === 1 ? "seat" : "seats"}${seats > 1 ? `, one for each person` : ""}.`
                      : `${seatLabels.join(", ")} ${seatLabels.length === 1 ? "is" : "are"} yours if you book now.`}
                  </p>
                </div>
              )}
              {fieldError("seat_ids") && <p className="text-[13px] text-danger">{fieldError("seat_ids")}</p>}
            </>
          )}
        </div>
      </Card>
    );
  }

  function detailsStep() {
    return (
      <>
        <Card>
          <CardHeader title={user ? "Booking as" : "Your details"} description={user ? `${user.name} · ${user.email}` : "We'll send your confirmation here. No account needed."} />
          <div className="space-y-4 p-5 sm:p-6">
            {formError && (
              <Alert tone="danger" icon={AlertCircle}>
                {formError}
              </Alert>
            )}
            {!user && (
              <>
                <TextField label="Full name" name="name" autoComplete="name" value={details.name} onChange={(event) => setDetails({ ...details, name: event.target.value })} error={errors.name} required />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField label="Email" name="email" type="email" autoComplete="email" value={details.email} onChange={(event) => setDetails({ ...details, email: event.target.value })} error={errors.email} required />
                  <TextField label="Phone" name="phone" type="tel" autoComplete="tel" value={details.phone} onChange={(event) => setDetails({ ...details, phone: event.target.value })} error={errors.phone} required />
                </div>
              </>
            )}
            <TextareaField label="Anything we should know?" name="notes" rows={2} value={details.notes} onChange={(event) => setDetails({ ...details, notes: event.target.value })} error={errors.notes} hint="Optional" />
          </div>
        </Card>

        <div className="space-y-3">
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
            <Button variant="outline" onClick={onBack} disabled={submitting}>
              <ArrowLeft className="size-4" /> Back
            </Button>
            <Button size="lg" disabled={!ready || submitting} onClick={submit}>
              {submitting ? <DotLoader className="text-current" label="Holding your space" /> : holdLabel}
            </Button>
          </div>
          <p className="flex items-start gap-1.5 text-xs text-muted sm:justify-end">
            <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-success" />
            {shownQuote?.requires_approval
              ? "Our team reviews requests for this space. You'll pay once it's approved."
              : `We hold the space for ${shownQuote?.hold_minutes ?? 15} minutes while you pay. It's confirmed as soon as payment goes through.`}
          </p>
          <p className="text-xs text-muted sm:text-right">
            By booking you agree to our{" "}
            <Link href="/terms" className="font-semibold text-foreground hover:underline">
              terms
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="font-semibold text-foreground hover:underline">
              privacy policy
            </Link>
            .
          </p>
        </div>
      </>
    );
  }
}
