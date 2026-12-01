"use client";

import { ArrowUp } from "lucide-react";
import type { SeatMap } from "@/lib/types";
import { cn } from "@/lib/utils";

type Seat = SeatMap["seats"][number];
export type SeatState = "available" | "selected" | "booked" | "reserved" | "unused";
type Facing = "left" | "right";

/** The workspace's 22 seats, as on the printed seating plan. */
const ZONE_A = ["A08", "A07", "A06", "A05", "A04", "A03", "A02", "A01"];
const ZONE_B_TABLES: [string, string, string][] = [
  ["Table 4", "B07", "B08"],
  ["Table 3", "B05", "B06"],
  ["Table 2", "B03", "B04"],
  ["Table 1", "B01", "B02"],
];
const ZONE_C = ["C01", "C02", "C03", "C04", "C05", "C06"];
const PLAN_LABELS = [...ZONE_A, ...ZONE_B_TABLES.flatMap(([, left, right]) => [left, right]), ...ZONE_C];

const STATE_STYLES: Record<SeatState, { back: string; seat: string; text: string; label: string }> = {
  available: { back: "fill-[#24456b]", seat: "fill-[#2f5480]", text: "fill-white", label: "free" },
  selected: { back: "fill-[#3f8a58]", seat: "fill-[#4f9e68]", text: "fill-white", label: "your choice" },
  booked: { back: "fill-[#b9b9b9]", seat: "fill-[#cbcbcb]", text: "fill-[#6b6b6b]", label: "booked" },
  reserved: { back: "fill-[#cf9443]", seat: "fill-[#e2a853]", text: "fill-white", label: "reserved, may free up" },
  unused: { back: "fill-[#e3e3e3]", seat: "fill-[#ededed]", text: "fill-[#9a9a9a]", label: "not in use" },
};

/** True when the space's seats are named like the seating plan (A01 to C06), so it can be drawn as the room. */
export function usesFloorPlan(seats: Seat[]): boolean {
  const labels = new Set(seats.map((seat) => seat.label.toUpperCase()));
  return PLAN_LABELS.filter((label) => labels.has(label)).length >= PLAN_LABELS.length / 2;
}

export function seatState(seat: Seat | undefined, picked: boolean): SeatState {
  if (!seat) return "unused";
  if (picked) return "selected";
  if (seat.available) return "available";
  return seat.status === "booked" ? "booked" : "reserved";
}

/** A chair seen from above: the backrest on one side and the seat facing the other, like the legend. */
function ChairGlyph({ state, label, facing = "right", className }: { state: SeatState; label?: string; facing?: Facing; className?: string }) {
  const style = STATE_STYLES[state];
  return (
    <svg viewBox="0 0 64 48" className={className} aria-hidden>
      <g transform={facing === "left" ? "translate(64 0) scale(-1 1)" : undefined}>
        <rect x="2" y="2" width="12" height="44" rx="6" className={style.back} />
        <rect x="10" y="4" width="50" height="40" rx="11" className={style.seat} />
      </g>
      {label && (
        <text x={facing === "left" ? 28 : 36} y="29.5" textAnchor="middle" className={cn("font-sans text-[15px] font-bold", style.text)}>
          {label}
        </text>
      )}
    </svg>
  );
}

function SeatButton({ label, seat, picked, onToggle, facing }: { label: string; seat?: Seat; picked: boolean; onToggle: (id: number) => void; facing: Facing }) {
  const state = seatState(seat, picked);
  const clickable = seat && (seat.available || picked);
  return (
    <button
      type="button"
      disabled={!clickable}
      aria-pressed={picked}
      aria-label={`Seat ${label}, ${STATE_STYLES[state].label}`}
      title={`${label}: ${STATE_STYLES[state].label}`}
      onClick={() => seat && onToggle(seat.id)}
      className={cn(
        "rounded-lg transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2",
        clickable ? "cursor-pointer hover:scale-105 hover:drop-shadow-md" : "cursor-not-allowed",
      )}
    >
      <ChairGlyph state={state} label={label} facing={facing} className="h-11 w-[58px] sm:h-12 sm:w-16" />
    </button>
  );
}

function Wood({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <div className={cn("flex items-center justify-center rounded-md border border-[#d9a85c] bg-gradient-to-b from-[#f5cf8e] to-[#e9b96c] text-center font-semibold text-[#3b2a12] shadow-sm", className)}>
      {children}
    </div>
  );
}

function ZoneChip({ title, free, total }: { title: string; free: number; total: number }) {
  return (
    <div className="mx-auto mb-5 w-fit whitespace-nowrap rounded-full bg-[#c9d6ef] px-3.5 py-1.5 text-center text-xs font-semibold leading-tight text-[#1e2a4a]">
      {title}
      <span className="block text-xs font-medium">
        {free} of {total} free
      </span>
    </div>
  );
}

function Walkway() {
  return (
    <div className="relative flex flex-col items-center pt-14" aria-hidden>
      <ArrowUp className="size-4 text-[#6b7280]" />
      <div className="w-px flex-1 border-l-2 border-dashed border-[#9ca3af]" />
      <span className="absolute top-1/2 -translate-y-1/2 -rotate-90 bg-[#fbf4ee] px-1 text-sm font-medium tracking-wide text-[#6b7280]">Walkway</span>
    </div>
  );
}

/** The curved sofa, coffee table and poufs in the lounge: decoration, not bookable seats. */
function Lounge() {
  return (
    <svg viewBox="0 0 200 190" className="mx-auto my-4 h-36 w-auto sm:h-40" aria-hidden>
      <path d="M70 18c-40 4-62 38-58 82 4 40 30 72 66 78 14 2 20-8 12-16-22-16-34-40-32-64 2-26 22-44 46-50 22-6 26-24 6-30z" fill="#e9dcc6" stroke="#d4c3a6" strokeWidth="3" />
      <rect x="64" y="20" width="44" height="34" rx="8" transform="rotate(-18 86 37)" fill="#24456b" />
      <circle cx="138" cy="108" r="30" fill="#efc17a" stroke="#d9a85c" strokeWidth="3" />
      <rect x="126" y="98" width="20" height="16" rx="2" transform="rotate(-25 136 106)" fill="#fff" stroke="#d1d5db" />
      <circle cx="168" cy="62" r="16" fill="#eadfcb" stroke="#d4c3a6" strokeWidth="3" />
      <circle cx="122" cy="160" r="16" fill="#eadfcb" stroke="#d4c3a6" strokeWidth="3" />
    </svg>
  );
}

/**
 * The workspace drawn as a room: Zone C (meeting table and lounge), Zone B (four shared tables) and
 * Zone A (the wall workstation), with the walkways between them and the entrance at the bottom.
 */
export function FloorPlan({ seats, picked, onToggle }: { seats: Seat[]; picked: number[]; onToggle: (id: number) => void }) {
  const byLabel = new Map(seats.map((seat) => [seat.label.toUpperCase(), seat]));
  const seat = (label: string) => byLabel.get(label);
  const isPicked = (label: string) => {
    const found = seat(label);
    return found ? picked.includes(found.id) : false;
  };
  const free = (labels: string[]) => labels.filter((label) => seat(label)?.available).length;
  const extra = seats.filter((item) => !PLAN_LABELS.includes(item.label.toUpperCase()));
  const button = (label: string, facing: Facing) => <SeatButton key={label} label={label} seat={seat(label)} picked={isPicked(label)} onToggle={onToggle} facing={facing} />;
  const zoneB = ZONE_B_TABLES.flatMap(([, left, right]) => [left, right]);

  return (
    <div className="space-y-4">
      <div className="-mx-5 overflow-x-auto px-5 pb-2 sm:mx-0 sm:px-0">
        <div className="min-w-[640px] rounded-2xl border-2 border-[#4b5563] bg-[#fbf4ee] px-4 pb-4 pt-3 dark:border-[#9ca3af]">
          <p className="mb-3 text-center text-sm font-medium text-[#4b5563]">Rear of workspace</p>

          <div className="grid grid-cols-[1fr_28px_1fr_28px_0.85fr] gap-x-2">
            {/* Zone C: meeting and lounge */}
            <div>
              <ZoneChip title="Zone C: Meeting & lounge" free={free(ZONE_C)} total={ZONE_C.length} />
              <div className="flex items-center justify-center gap-1">
                {button("C05", "right")}
                <Wood className="h-24 w-14 text-xs" />
                {button("C06", "left")}
              </div>
              <Lounge />
              <div className="flex items-center justify-center gap-1">
                <div className="flex flex-col gap-2">
                  {button("C01", "right")}
                  {button("C02", "right")}
                </div>
                <Wood className="h-32 w-20 flex-col text-sm leading-tight">
                  C Table
                  <span className="text-[11px] font-medium">4 seater</span>
                </Wood>
                <div className="flex flex-col gap-2">
                  {button("C03", "left")}
                  {button("C04", "left")}
                </div>
              </div>
            </div>

            <Walkway />

            {/* Zone B: shared tables */}
            <div>
              <ZoneChip title="Zone B: Shared tables" free={free(zoneB)} total={zoneB.length} />
              <div className="flex flex-col items-center gap-5">
                {ZONE_B_TABLES.map(([table, left, right]) => (
                  <div key={table} className="flex items-center gap-1">
                    {button(left, "right")}
                    <Wood className="h-[4.5rem] w-20 text-sm">{table}</Wood>
                    {button(right, "left")}
                  </div>
                ))}
              </div>
            </div>

            <Walkway />

            {/* Zone A: wall workstation */}
            <div>
              <ZoneChip title="Zone A: Wall workstation" free={free(ZONE_A)} total={ZONE_A.length} />
              <div className="flex justify-center gap-1">
                <div className="flex flex-col gap-1">{ZONE_A.map((label) => button(label, "right"))}</div>
                <Wood className="w-12">
                  <span className="rotate-90 whitespace-nowrap text-xs tracking-wide">Wall workstation</span>
                </Wood>
                <div className="w-1.5 rounded-full bg-[#4b5563]" aria-hidden />
              </div>
            </div>
          </div>

          <p className="mt-4 flex flex-col items-center gap-1 text-sm font-medium text-[#4b5563]">
            <ArrowUp className="size-4" />
            <span className="rounded-full bg-[#c9d6ef] px-4 py-1 text-[#1e2a4a]">Entrance side</span>
          </p>
        </div>
      </div>

      {extra.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold text-muted">Other seats</p>
          <div className="flex flex-wrap gap-2">{extra.map((item) => button(item.label, "right"))}</div>
        </div>
      )}

      <SeatLegend />
    </div>
  );
}

/** The four seat states, as drawn on the plan. */
export function SeatLegend({ className }: { className?: string }) {
  const states: [SeatState, string][] = [
    ["available", "Available"],
    ["selected", "Selected"],
    ["booked", "Booked"],
    ["reserved", "Reserved"],
  ];
  return (
    <ul className={cn("flex flex-wrap items-center gap-x-5 gap-y-2", className)} aria-label="Seat colours">
      {states.map(([state, label]) => (
        <li key={state} className="flex items-center gap-2 text-[13px] text-muted">
          <ChairGlyph state={state} className="h-5 w-7" />
          {label}
        </li>
      ))}
      <li className="text-[13px] text-muted">Reserved seats are held for someone paying and may free up.</li>
    </ul>
  );
}
