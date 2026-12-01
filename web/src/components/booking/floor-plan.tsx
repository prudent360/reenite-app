"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUp } from "lucide-react";
import type { SeatMap } from "@/lib/types";
import { cn } from "@/lib/utils";

type Seat = SeatMap["seats"][number];
export type SeatState = "available" | "selected" | "booked" | "reserved" | "unused";
type Facing = "left" | "right";
type ChairKind = "armchair" | "office" | "tub";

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

/** Colours for each state: the chair's frame, its cushion, and the seat name written on it. */
const PALETTE: Record<SeatState, { frame: string; cushion: string; text: string; label: string }> = {
  available: { frame: "#1f3c5f", cushion: "#2c5282", text: "#ffffff", label: "free" },
  selected: { frame: "#2f7446", cushion: "#4a9a62", text: "#ffffff", label: "your choice" },
  booked: { frame: "#a9a9a9", cushion: "#c9c9c9", text: "#6b6b6b", label: "booked" },
  reserved: { frame: "#c2853a", cushion: "#e2a853", text: "#ffffff", label: "reserved, may free up" },
  unused: { frame: "#dcdcdc", cushion: "#ebebeb", text: "#a3a3a3", label: "not in use" },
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

/**
 * A chair seen from above, facing right (mirrored to face left). Three kinds, as in the plan:
 * blue armchairs, office chairs on wheels at the wall desk, and round tub chairs at the C Table.
 */
function Chair({ kind, state, label, facing = "right", className }: { kind: ChairKind; state: SeatState; label?: string; facing?: Facing; className?: string }) {
  const { frame, cushion, text } = PALETTE[state];
  const mirror = facing === "left" ? "translate(80 0) scale(-1 1)" : undefined;
  // The name sits on the cushion, which is off-centre (away from the backrest).
  const textX = facing === "left" ? 36 : 44;

  return (
    <svg viewBox="0 0 80 64" className={className} aria-hidden>
      <g transform={mirror}>
        {kind === "armchair" && (
          <>
            <rect x="4" y="6" width="18" height="52" rx="8" fill={frame} />
            <rect x="12" y="2" width="56" height="14" rx="7" fill={frame} />
            <rect x="12" y="48" width="56" height="14" rx="7" fill={frame} />
            <rect x="16" y="12" width="52" height="40" rx="10" fill={cushion} />
          </>
        )}
        {kind === "office" && (
          <>
            <rect x="26" y="0" width="22" height="6" rx="3" fill={frame} />
            <rect x="26" y="58" width="22" height="6" rx="3" fill={frame} />
            <rect x="4" y="8" width="16" height="48" rx="8" fill={frame} />
            <rect x="22" y="5" width="30" height="9" rx="4.5" fill={frame} />
            <rect x="22" y="50" width="30" height="9" rx="4.5" fill={frame} />
            <rect x="16" y="11" width="48" height="42" rx="12" fill={cushion} />
            <rect x="62" y="22" width="8" height="20" rx="4" fill={frame} />
          </>
        )}
        {kind === "tub" && (
          <>
            <path d="M44 2 C18 2 2 16 2 32 C2 48 18 62 44 62 L44 50 C26 50 16 42 16 32 C16 22 26 14 44 14 Z" fill={frame} />
            <rect x="16" y="12" width="52" height="40" rx="14" fill={cushion} />
          </>
        )}
      </g>
      {label && (
        <text x={textX} y="37" textAnchor="middle" fill={text} className="font-sans text-[17px] font-bold">
          {label}
        </text>
      )}
    </svg>
  );
}

function SeatButton({
  label,
  seat,
  picked,
  onToggle,
  facing,
  kind,
  showLabel = true,
}: {
  label: string;
  seat?: Seat;
  picked: boolean;
  onToggle: (id: number) => void;
  facing: Facing;
  kind: ChairKind;
  showLabel?: boolean;
}) {
  const state = seatState(seat, picked);
  const clickable = seat && (seat.available || picked);
  return (
    <button
      type="button"
      disabled={!clickable}
      aria-pressed={picked}
      aria-label={`Seat ${label}, ${PALETTE[state].label}`}
      title={`${label}: ${PALETTE[state].label}`}
      onClick={() => seat && onToggle(seat.id)}
      className={cn(
        "rounded-xl transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2",
        clickable ? "cursor-pointer hover:scale-105 hover:drop-shadow-md" : "cursor-not-allowed",
      )}
    >
      <Chair kind={kind} state={state} label={showLabel ? label : undefined} facing={facing} className="h-14 w-[70px] drop-shadow-sm sm:h-16 sm:w-20" />
    </button>
  );
}

/** A wooden table or desk, with faint grain lines like the plan. */
function Wood({ className, children }: { className?: string; children?: React.ReactNode }) {
  return (
    <div
      className={cn("relative flex items-center justify-center overflow-hidden rounded-lg border border-[#d6a75f] text-center font-semibold text-[#2f2410] shadow-[0_2px_0_#c9944a]", className)}
      style={{
        backgroundColor: "#efcf98",
        backgroundImage: "repeating-linear-gradient(90deg, rgba(160,110,40,0.10) 0 1px, transparent 1px 18px), linear-gradient(180deg, #f3d6a5, #e9c487)",
      }}
    >
      {children}
    </div>
  );
}

function ZoneChip({ title, free, total }: { title: string; free: number; total: number }) {
  return (
    <div className="mx-auto mb-6 w-fit whitespace-nowrap rounded-full bg-[#c9d6ef] px-4 py-1.5 text-center text-[13px] font-semibold leading-tight text-[#1e2a4a]">
      {title}
      <span className="block text-xs font-medium text-[#3b4a6b]">
        {free} of {total} free
      </span>
    </div>
  );
}

function Walkway() {
  return (
    <div className="relative flex flex-col items-center pt-20" aria-hidden>
      <ArrowUp className="size-5 text-[#6b7280]" strokeWidth={1.75} />
      <div className="w-px flex-1 border-l-2 border-dashed border-[#9ca3af]" />
      <span className="absolute top-1/2 -translate-y-1/2 -rotate-90 bg-[#f5f1ea] px-1.5 text-base font-medium tracking-wide text-[#6b7280]">Walkway</span>
    </div>
  );
}

/** The curved sofa with its Reenite cushion, the coffee table and two poufs: decoration, not bookable seats. */
function Lounge() {
  return (
    <svg viewBox="0 0 230 210" className="mx-auto my-6 h-52 w-auto sm:h-56" aria-hidden>
      <defs>
        <linearGradient id="sofa" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#efe4d1" />
          <stop offset="1" stopColor="#e2d3b8" />
        </linearGradient>
      </defs>
      <path
        d="M88 14c-46 2-80 34-82 80-2 50 30 92 78 104 20 5 30-10 18-22-32-24-46-54-42-84 4-30 30-50 66-52 40-2 58 20 52 40 18-6 24-28 10-46-16-18-50-22-100-20z"
        fill="url(#sofa)"
        stroke="#d6c5a6"
        strokeWidth="3"
      />
      <path d="M40 100c2-30 24-52 58-56" fill="none" stroke="#d6c5a6" strokeWidth="2" />
      <g transform="rotate(-14 104 52)">
        <rect x="76" y="30" width="58" height="44" rx="8" fill="#1f3c5f" />
        <text x="105" y="57" textAnchor="middle" fill="#ffffff" className="font-sans text-[13px] font-bold">
          Reenite
        </text>
      </g>
      <circle cx="160" cy="132" r="34" fill="#e9c487" stroke="#d6a75f" strokeWidth="3" />
      <rect x="146" y="120" width="26" height="20" rx="2" transform="rotate(-28 159 130)" fill="#ffffff" stroke="#d1d5db" />
      <circle cx="196" cy="84" r="20" fill="#ece3d2" stroke="#d6c5a6" strokeWidth="3" />
      <circle cx="140" cy="188" r="20" fill="#ece3d2" stroke="#d6c5a6" strokeWidth="3" />
    </svg>
  );
}

/** The room's drawn width; it's scaled down to fit narrower cards rather than scrolling sideways. */
const ROOM_WIDTH = 900;

/**
 * Shows `children` at `width` pixels wide, scaled down to fit its container. Measured before paint,
 * and re-measured when the container resizes.
 */
function FitToWidth({ width, children }: { width: number; children: React.ReactNode }) {
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: 0 });

  useLayoutEffect(() => {
    const measure = () => {
      if (!outer.current || !inner.current) return;
      const scale = Math.min(1, outer.current.clientWidth / width);
      setFit({ scale, height: inner.current.offsetHeight * scale });
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (outer.current) observer.observe(outer.current);
    if (inner.current) observer.observe(inner.current);
    return () => observer.disconnect();
  }, [width]);

  return (
    <div ref={outer} className="relative w-full overflow-hidden" style={{ height: fit.height || undefined }}>
      <div ref={inner} style={{ width, transform: `scale(${fit.scale})`, transformOrigin: "top left" }}>
        {children}
      </div>
    </div>
  );
}

/**
 * The workspace drawn as a room, like the printed seating plan: Zone C (meeting table, lounge and
 * the C Table), Zone B (four shared tables) and Zone A (the wall workstation), with the walkways
 * between them and the entrance at the bottom.
 *
 * Wide enough (tablets and up), the whole room shows, scaled to fit. On phones, where that would
 * make the seats too small to tap, the zones stack one under another instead. Never scrolls sideways.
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
  const chair = (label: string, facing: Facing, kind: ChairKind, showLabel = true) => (
    <SeatButton key={label} label={label} seat={seat(label)} picked={isPicked(label)} onToggle={onToggle} facing={facing} kind={kind} showLabel={showLabel} />
  );
  const zoneB = ZONE_B_TABLES.flatMap(([, left, right]) => [left, right]);

  const zoneC = (
    <div>
      <ZoneChip title="Zone C: Meeting & lounge" free={free(ZONE_C)} total={ZONE_C.length} />
      <div className="flex items-center justify-center">
        {chair("C05", "right", "armchair")}
        <Wood className="-mx-1 h-32 w-20" />
        {chair("C06", "left", "armchair")}
      </div>
      <Lounge />
      <div className="flex items-center justify-center">
        <div className="flex flex-col gap-3">
          {chair("C01", "right", "tub")}
          {chair("C02", "right", "tub")}
        </div>
        <Wood className="-mx-1 h-44 w-28 flex-col text-lg leading-tight">
          C Table
          <span className="text-sm font-medium">(4 seater)</span>
        </Wood>
        <div className="flex flex-col gap-3">
          {chair("C03", "left", "tub")}
          {chair("C04", "left", "tub")}
        </div>
      </div>
    </div>
  );

  const zoneBTables = (
    <div>
      <ZoneChip title="Zone B: Shared tables" free={free(zoneB)} total={zoneB.length} />
      <div className="flex flex-col items-center gap-8">
        {ZONE_B_TABLES.map(([table, left, right]) => (
          <div key={table} className="flex items-center">
            {chair(left, "right", "armchair")}
            <Wood className="-mx-1 h-28 w-28 text-lg">{table}</Wood>
            {chair(right, "left", "armchair")}
          </div>
        ))}
      </div>
    </div>
  );

  // The wall workstation, with the seat names written on the desk as in the plan.
  const zoneA = (
    <div>
      <ZoneChip title="Zone A: Wall workstation" free={free(ZONE_A)} total={ZONE_A.length} />
      <div className="flex justify-center">
        <div className="flex flex-col gap-2">{ZONE_A.map((label) => chair(label, "right", "office", false))}</div>
        <Wood className="-ml-1 flex-col justify-around gap-2 px-5 py-0">
          {ZONE_A.map((label) => (
            <span key={label} className={cn("flex h-14 items-center text-lg sm:h-16", seatState(seat(label), isPicked(label)) === "selected" && "text-[#2f7446]")}>
              {label}
            </span>
          ))}
        </Wood>
        <div className="ml-2 w-1.5 rounded-full bg-[#6b7280]" aria-hidden />
      </div>
    </div>
  );

  const entrance = (
    <p className="mt-5 flex flex-col items-center gap-1 text-sm font-medium text-[#4b5563]">
      <ArrowUp className="size-4" />
      <span className="rounded-full bg-[#c9d6ef] px-4 py-1 text-[#1e2a4a]">Entrance side</span>
    </p>
  );

  return (
    <div className="@container space-y-4">
      {/* Tablets and up: the whole room, scaled to fit the card. */}
      <div className="hidden @min-[600px]:block">
        <FitToWidth width={ROOM_WIDTH}>
          <div className="rounded-2xl border-2 border-[#4b5563] bg-[#f5f1ea] px-4 pb-5 pt-4">
            <p className="mb-4 text-center text-lg font-semibold text-[#55595f]">Rear of workspace</p>
            <div className="grid grid-cols-[1fr_32px_1fr_32px_1fr] gap-x-2">
              {zoneC}
              <Walkway />
              {zoneBTables}
              <Walkway />
              {zoneA}
            </div>
            {entrance}
          </div>
        </FitToWidth>
      </div>

      {/* Phones: one zone under another, full size so every seat is easy to tap. */}
      <div className="space-y-3 @min-[600px]:hidden">
        <p className="text-center text-[13px] text-muted">The room from the rear to the entrance: Zone C on the left, Zone B in the middle, Zone A along the wall.</p>
        {[zoneC, zoneBTables, zoneA].map((zone, index) => (
          <div key={index} className="rounded-2xl border border-[#d8d2c7] bg-[#f5f1ea] px-3 py-4">
            {zone}
          </div>
        ))}
      </div>

      {extra.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-semibold text-muted">Other seats</p>
          <div className="flex flex-wrap gap-2">{extra.map((item) => chair(item.label, "right", "armchair"))}</div>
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
          <Chair kind="armchair" state={state} className="h-6 w-8" />
          {label}
        </li>
      ))}
      <li className="text-[13px] text-muted">Reserved seats are held for someone paying, or kept for a member, and may free up.</li>
    </ul>
  );
}
