"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition } from "react";
import { AlertCircle, CalendarDays, Clock, History, Minus, Plus, Search, Ticket, UserPlus, UserRound, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Alert, Card, CardHeader } from "@/components/ui/card";
import { SelectField, SwitchField, TextField, TextareaField } from "@/components/ui/form";
import { DotLoader } from "@/components/ui/loader";
import { createStaffBooking, getStaffBookingQuote, type StaffBookingInput } from "@/lib/actions/bookings";
import { searchCustomers } from "@/lib/actions/finance";
import { formatWhen } from "@/lib/booking-format";
import type { RateUnit, StaffBookingOptions, StaffBookingQuote, StaffBookingSettlement } from "@/lib/types";
import { cn, formatNaira } from "@/lib/utils";
import { rateUnits } from "@/lib/workspace";

type Customer = { id: number; name: string; email: string };

const unitLabel: Record<RateUnit, string> = { hour: "hour", day: "day", week: "week", month: "month" };

const settlements: { value: StaffBookingSettlement; title: string; body: string }[] = [
  { value: "cash", title: "Paid in cash", body: "Recorded as a desk payment." },
  { value: "pos", title: "Paid by POS", body: "Recorded as a desk payment." },
  { value: "bank_transfer", title: "Paid by transfer", body: "You've seen the money in the account." },
  { value: "pending", title: "Pay later", body: "They get a link and a day to pay online." },
  { value: "complimentary", title: "Complimentary", body: "Nothing to pay." },
];

/**
 * Staff booking a space for a customer: someone at the desk, on the phone, or a visit that already
 * happened. Priced live like the customer form, but any date and time can be chosen and staff say
 * how it was paid.
 */
export function StaffBookingForm({ options }: { options: StaffBookingOptions }) {
  const router = useRouter();
  const { spaces, today } = options;

  // Who it's for: an existing customer, or details for someone new.
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [query, setQuery] = useState("");
  const [matches, setMatches] = useState<Customer[]>([]);
  const [isNew, setIsNew] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: "", email: "", phone: "" });

  const [spaceSlug, setSpaceSlug] = useState(spaces[0]?.slug ?? "");
  const space = spaces.find((item) => item.slug === spaceSlug) ?? null;
  const [unit, setUnit] = useState<RateUnit>((space?.games.length ?? 0) > 0 ? "hour" : (space?.rates[0]?.unit ?? "hour"));
  const [date, setDate] = useState(today);
  const [startTime, setStartTime] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [seats, setSeats] = useState(1);
  const [addons, setAddons] = useState<Record<number, number>>({});
  const [usePass, setUsePass] = useState(false);
  // Spaces with packages (e.g. the podcast studio) are booked by package instead of their rates.
  const [packageId, setPackageId] = useState<number | null>(space?.packages[0]?.id ?? null);
  const byPackage = (space?.packages.length ?? 0) > 0;
  // Games spaces (the PS5) are booked by the hour at the chosen game's price.
  const [gameId, setGameId] = useState<number | null>(space?.games[0]?.id ?? null);
  const byGame = !byPackage && (space?.games.length ?? 0) > 0;

  const [settlement, setSettlement] = useState<StaffBookingSettlement | null>(null);
  const [paidOn, setPaidOn] = useState(today);
  const [paymentNote, setPaymentNote] = useState("");
  // null follows the booking: on for upcoming bookings, off for visits that already ended.
  const [notifyChoice, setNotifyChoice] = useState<boolean | null>(null);
  const [notes, setNotes] = useState("");

  const [quote, setQuote] = useState<StaffBookingQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [pricing, startPricing] = useTransition();
  const [saving, startSaving] = useTransition();
  const [errors, setErrors] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (customer || isNew || query.trim().length < 2) return;
    const timer = setTimeout(async () => setMatches(await searchCustomers(query)), 300);
    return () => clearTimeout(timer);
  }, [query, customer, isNew]);

  const hourly = byPackage || unit === "hour";
  const needsStart = hourly && !startTime;
  const input: StaffBookingInput | null = useMemo(
    () =>
      space && date && !needsStart
        ? {
            space: space.slug,
            date,
            start_time: startTime || null,
            rate_unit: byPackage ? "package" : unit,
            quantity: byPackage ? 1 : quantity,
            package_id: byPackage ? packageId : null,
            game_id: byGame ? gameId : null,
            seats,
            addons: Object.entries(addons).filter(([, count]) => count > 0).map(([id, count]) => ({ id: Number(id), quantity: count })),
            use_pass: usePass,
            customer_id: customer?.id ?? null,
          }
        : null,
    [space, date, needsStart, startTime, unit, byPackage, packageId, byGame, gameId, quantity, seats, addons, usePass, customer],
  );

  // Live price whenever the booking changes and is complete enough to price.
  useEffect(() => {
    if (!input) return;
    const timer = setTimeout(() => {
      startPricing(async () => {
        const result = await getStaffBookingQuote(input);
        if (result.ok && result.data) {
          setQuote(result.data);
          setQuoteError(null);
          if (!result.data.eligible_pass) setUsePass(false);
        } else {
          setQuote(null);
          setQuoteError(Object.values(result.errors ?? {})[0]?.[0] ?? result.message ?? "We couldn't price this booking.");
        }
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [input]);

  const shownQuote = input ? quote : null;
  const shownQuoteError = input ? quoteError : null;
  const notify = notifyChoice ?? !shownQuote?.ended;
  const free = shownQuote?.total === 0;
  // Pay later only works before the booking starts; a free booking has nothing to settle.
  const effectiveSettlement: StaffBookingSettlement | null = free ? "complimentary" : settlement === "pending" && shownQuote?.started ? null : settlement;
  const hasCustomer = isNew ? newCustomer.name.trim() !== "" && newCustomer.email.trim() !== "" : customer !== null;
  const ready = hasCustomer && shownQuote !== null && !pricing && effectiveSettlement !== null;
  const fieldError = (key: string) => errors[key];

  function chooseSpace(slug: string) {
    const next = spaces.find((item) => item.slug === slug);
    setSpaceSlug(slug);
    setAddons({});
    setUsePass(false);
    setSeats((value) => Math.min(value, next?.capacity ?? 1));
    setPackageId(next?.packages[0]?.id ?? null);
    setGameId(next?.games[0]?.id ?? null);
    if (next && next.games.length > 0) {
      setUnit("hour");
    } else if (next && !next.rates.some((rate) => rate.unit === unit)) {
      setUnit(next.rates[0]?.unit ?? "hour");
      setQuantity(1);
    }
  }

  function submit() {
    if (!input || !effectiveSettlement) return;
    setErrors({});
    startSaving(async () => {
      const paid = effectiveSettlement === "cash" || effectiveSettlement === "pos" || effectiveSettlement === "bank_transfer";
      const result = await createStaffBooking({
        ...input,
        customer_id: isNew ? null : (customer?.id ?? null),
        customer: isNew ? { name: newCustomer.name.trim(), email: newCustomer.email.trim(), phone: newCustomer.phone.trim() || null } : null,
        settlement: effectiveSettlement,
        notify_customer: notify,
        payment_note: paid ? paymentNote.trim() || null : null,
        paid_on: effectiveSettlement === "bank_transfer" ? paidOn : null,
        notes: notes.trim() || null,
      });
      if (result.ok && result.data) {
        toast.success("Booking added.");
        router.push(`/admin/bookings/${result.data.reference}`);
        return;
      }
      setErrors(result.errors ?? {});
      toast.error(result.message ?? "Please check the highlighted fields.");
    });
  }

  if (!space) {
    return (
      <Alert tone="warning" icon={AlertCircle}>
        There are no active spaces with prices yet. Add one in Workspace first.
      </Alert>
    );
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
      <div className="space-y-6">
        {customerCard()}
        {bookingCard()}
        {paymentCard()}
      </div>
      <div className="lg:sticky lg:top-24">{summary()}</div>
    </div>
  );

  function customerCard() {
    return (
      <Card>
        <CardHeader
          title="Customer"
          action={
            !customer && (
              <Button variant="ghost" size="sm" onClick={() => setIsNew(!isNew)}>
                {isNew ? (
                  <>
                    <Search className="size-4" /> Find a customer
                  </>
                ) : (
                  <>
                    <UserPlus className="size-4" /> New customer
                  </>
                )}
              </Button>
            )
          }
        />
        <div className="space-y-4 p-5 sm:p-6">
          {customer ? (
            <div className="flex items-center gap-3 rounded-xl border border-border p-3">
              <span className="flex size-10 items-center justify-center rounded-full bg-navy-900 text-white dark:bg-navy-700">
                <UserRound className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-foreground" data-private>{customer.name}</p>
                <p className="text-sm text-muted">{customer.email}</p>
              </div>
              <Button variant="ghost" size="icon" className="size-9" onClick={() => setCustomer(null)} aria-label="Change customer">
                <X className="size-4" />
              </Button>
            </div>
          ) : isNew ? (
            <>
              <TextField label="Full name" name="customer_name" value={newCustomer.name} onChange={(event) => setNewCustomer({ ...newCustomer, name: event.target.value })} error={fieldError("customer.name")} required />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Email" name="customer_email" type="email" value={newCustomer.email} onChange={(event) => setNewCustomer({ ...newCustomer, email: event.target.value })} error={fieldError("customer.email")} required />
                <TextField label="Phone" name="customer_phone" type="tel" value={newCustomer.phone} onChange={(event) => setNewCustomer({ ...newCustomer, phone: event.target.value })} error={fieldError("customer.phone")} hint="Optional" />
              </div>
              <p className="text-[13px] text-muted">They get a guest record, like people who book on the site without an account. It becomes a full account if they sign up with this email.</p>
            </>
          ) : (
            <div className="relative">
              <TextField
                label="Find a customer"
                name="customer_search"
                leading={<Search className="size-4" />}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Name, email or phone"
                error={fieldError("customer_id")}
                autoComplete="off"
              />
              {matches.length > 0 && query.trim().length >= 2 && (
                <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-border bg-surface shadow-pop">
                  {matches.map((match) => (
                    <li key={match.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setCustomer(match);
                          setMatches([]);
                        }}
                        className="flex w-full flex-col px-4 py-2.5 text-left hover:bg-surface-muted"
                      >
                        <span className="text-sm font-semibold text-foreground">{match.name}</span>
                        <span className="text-xs text-muted">{match.email}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      </Card>
    );
  }

  function bookingCard() {
    const current = space!;
    return (
      <Card>
        <CardHeader title="Booking" description="Any date works, including past visits. Notice and booking-ahead limits don't apply." />
        <div className="space-y-5 p-5 sm:p-6">
          <SelectField label="Space" name="space" value={spaceSlug} onChange={(event) => chooseSpace(event.target.value)}>
            {Array.from(new Set(spaces.map((item) => item.location_name))).map((location) => (
              <optgroup key={location} label={location}>
                {spaces
                  .filter((item) => item.location_name === location)
                  .map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {item.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </SelectField>

          {byPackage ? (
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Package">
              {current.packages.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={packageId === item.id}
                  onClick={() => setPackageId(item.id)}
                  className={cn("rounded-xl border p-3 text-left transition", packageId === item.id ? "border-brand-500 ring-1 ring-brand-500" : "border-border hover:border-navy-200")}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">{item.name}</span>
                    <span className="text-sm font-bold tabular-nums text-foreground">{formatNaira(item.price)}</span>
                  </span>
                  <span className="block text-xs text-muted">{item.duration_label}</span>
                </button>
              ))}
            </div>
          ) : byGame ? (
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Game">
              {current.games.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={gameId === item.id}
                  onClick={() => setGameId(item.id)}
                  className={cn("rounded-xl border p-3 text-left transition", gameId === item.id ? "border-brand-500 ring-1 ring-brand-500" : "border-border hover:border-navy-200")}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">{item.name}</span>
                    <span className="text-sm font-bold tabular-nums text-foreground">
                      {formatNaira(item.price)}
                      <span className="font-normal text-muted">/hr</span>
                    </span>
                  </span>
                </button>
              ))}
            </div>
          ) : (
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Book by">
            {current.rates.map((rate) => (
              <button
                key={rate.unit}
                type="button"
                role="radio"
                aria-checked={unit === rate.unit}
                onClick={() => {
                  setUnit(rate.unit);
                  setQuantity(1);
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
          )}
          {fieldError("package_id") && <p className="text-[13px] text-danger">{fieldError("package_id")?.[0]}</p>}
          {fieldError("game_id") && <p className="text-[13px] text-danger">{fieldError("game_id")?.[0]}</p>}

          <div className={cn("grid gap-4", byPackage ? "sm:grid-cols-2" : "sm:grid-cols-3")}>
            <TextField
              label={hourly ? "Date" : "Starting"}
              name="date"
              type="date"
              value={date}
              onChange={(event) => event.target.value && setDate(event.target.value)}
              leading={<CalendarDays className="size-4" />}
              error={fieldError("date")}
            />
            <TextField
              label={hourly ? "Start time" : "Arrival time"}
              name="start_time"
              type="time"
              step={900}
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
              leading={<Clock className="size-4" />}
              hint={hourly ? undefined : "Optional. Blank means opening time."}
              error={fieldError("start_time")}
            />
            {!byPackage && (
            <TextField
              label={`Number of ${unitLabel[unit]}s`}
              name="quantity"
              type="number"
              min={1}
              max={90}
              value={quantity}
              onChange={(event) => setQuantity(Math.max(1, Math.min(90, Number(event.target.value) || 1)))}
              error={fieldError("quantity")}
            />
            )}
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-border p-4">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <Users className="size-4 text-muted" /> Number of people
              </p>
              <p className="text-xs text-muted">
                Up to {current.capacity}
                {current.shared ? " · priced per person, seats given automatically" : ""}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Button variant="outline" size="icon" aria-label="Fewer people" disabled={seats <= 1} onClick={() => setSeats((value) => Math.max(1, value - 1))}>
                <Minus className="size-4" />
              </Button>
              <span className="w-6 text-center text-lg font-bold tabular-nums text-foreground" aria-live="polite">
                {seats}
              </span>
              <Button variant="outline" size="icon" aria-label="More people" disabled={seats >= current.capacity} onClick={() => setSeats((value) => Math.min(current.capacity, value + 1))}>
                <Plus className="size-4" />
              </Button>
            </div>
          </div>

          {current.addons.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-medium text-foreground">Extras</p>
              <ul className="divide-y divide-border rounded-xl border border-border">
                {current.addons.map((addon) => {
                  const count = addons[addon.id] ?? 0;
                  return (
                    <li key={addon.id} className="flex items-center justify-between gap-4 px-4 py-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground">{addon.name}</p>
                        <p className="text-xs text-muted">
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
                          disabled={Boolean(addon.max_quantity) && count >= (addon.max_quantity ?? 0)}
                          onClick={() => setAddons((value) => ({ ...value, [addon.id]: count + 1 }))}
                        >
                          <Plus className="size-4" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <TextareaField label="Notes" name="notes" rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} error={fieldError("notes")} hint="Optional. The customer can see these on their booking." />
        </div>
      </Card>
    );
  }

  function paymentCard() {
    const paid = effectiveSettlement === "cash" || effectiveSettlement === "pos" || effectiveSettlement === "bank_transfer";
    return (
      <Card>
        <CardHeader title="Payment" description={free ? "Nothing to pay for this booking." : "How the customer paid, or will pay."} />
        <div className="space-y-5 p-5 sm:p-6">
          {!free && (
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Payment">
              {settlements.map((option) => {
                const unavailable = option.value === "pending" && Boolean(shownQuote?.started);
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={effectiveSettlement === option.value}
                    disabled={unavailable}
                    onClick={() => setSettlement(option.value)}
                    className={cn(
                      "rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50",
                      effectiveSettlement === option.value ? "border-brand-500 ring-1 ring-brand-500" : "border-border hover:border-navy-200",
                    )}
                  >
                    <span className="block text-sm font-semibold text-foreground">{option.title}</span>
                    <span className="block text-xs text-muted">{unavailable ? "Only for bookings that haven't started." : option.body}</span>
                  </button>
                );
              })}
            </div>
          )}
          {fieldError("settlement") && <p className="text-[13px] text-danger">{fieldError("settlement")?.[0]}</p>}

          {paid && (
            <div className="grid gap-4 sm:grid-cols-2">
              {effectiveSettlement === "bank_transfer" && (
                <TextField label="Date received" name="paid_on" type="date" max={today} value={paidOn} onChange={(event) => setPaidOn(event.target.value)} error={fieldError("paid_on")} />
              )}
              <TextField label="Payment note" name="payment_note" value={paymentNote} onChange={(event) => setPaymentNote(event.target.value)} error={fieldError("payment_note")} hint="Optional, e.g. a receipt number." maxLength={255} />
            </div>
          )}

          <SwitchField
            label="Tell the customer"
            description={
              notify
                ? effectiveSettlement === "pending"
                  ? "They're emailed a link to pay, then their confirmation."
                  : "They're sent their confirmation and receipt, as if they booked themselves."
                : "No email or message is sent about this booking."
            }
            checked={notify}
            onChange={(event) => setNotifyChoice(event.target.checked)}
          />
        </div>
      </Card>
    );
  }

  function summary() {
    return (
      <Card>
        <CardHeader title="Summary" description={`${space!.name} · ${space!.location_name}`} />
        <div className="space-y-4 p-5 sm:p-6">
          {shownQuote && (
            <p className="flex items-center gap-2 text-sm text-foreground">
              <Clock className="size-4 text-muted" /> {formatWhen(shownQuote)}
            </p>
          )}
          {shownQuote?.started && (
            <Alert tone="info" icon={History}>
              {shownQuote.ended ? "This time has passed, so the booking is saved as completed." : "This booking is already under way. You can check them in once it's added."}
            </Alert>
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
              {effectiveSettlement === "complimentary" && !free && (
                <div className="flex justify-between gap-4 text-sm">
                  <span className="text-muted">Complimentary</span>
                  <span className="font-medium tabular-nums text-success">-{formatNaira(shownQuote.total)}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-border pt-3">
                <span className="font-semibold text-foreground">Total</span>
                <span className="text-2xl font-bold text-foreground">{formatNaira(effectiveSettlement === "complimentary" ? 0 : shownQuote.total)}</span>
              </div>
            </div>
          )}

          {shownQuote?.eligible_pass && (
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-border p-3">
              <input type="checkbox" checked={usePass} onChange={(event) => setUsePass(event.target.checked)} className="mt-1 size-4 accent-brand-500" />
              <span className="text-sm">
                <span className="flex items-center gap-1.5 font-semibold text-foreground">
                  <Ticket className="size-4 text-brand-500" /> Use their {shownQuote.eligible_pass.name} pass
                </span>
                <span className="text-muted">
                  Uses {shownQuote.eligible_pass.credits_needed} of {shownQuote.eligible_pass.credits_left} credits left.
                </span>
              </span>
            </label>
          )}

          <Button size="lg" className="w-full" disabled={!ready || saving} onClick={submit}>
            {saving ? <DotLoader className="text-current" label="Adding the booking" /> : "Add booking"}
          </Button>
          {!ready && !saving && (
            <p className="text-center text-xs text-muted">
              {!hasCustomer ? "Choose the customer first." : effectiveSettlement === null && shownQuote ? "Choose how it's paid." : null}
            </p>
          )}
        </div>
      </Card>
    );
  }
}
