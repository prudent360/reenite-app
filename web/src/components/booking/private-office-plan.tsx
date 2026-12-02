import { PALETTE, type SeatState } from "@/components/booking/floor-plan";
import { cn } from "@/lib/utils";

/**
 * The private office from above: walls, the door at the front, the desk with a laptop and mouse,
 * and the chair, coloured like the hot desk seats (free, yours, booked). Booked as a whole room,
 * so there's nothing to pick: the colour shows whether it's free at the chosen time.
 */
export function PrivateOfficePlan({ state = "available", className, label = "The private office" }: { state?: SeatState; className?: string; label?: string }) {
  const { frame, cushion } = PALETTE[state];

  return (
    <svg viewBox="0 0 300 330" role="img" aria-label={`${label}: a desk with a laptop and one chair, door at the front. ${PALETTE[state].label}.`} className={cn("h-auto w-full max-w-[300px]", className)}>
      <defs>
        <linearGradient id="office-desk" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f3d6a5" />
          <stop offset="1" stopColor="#e9c487" />
        </linearGradient>
        <filter id="office-shadow" x="-20%" y="-20%" width="140%" height="160%">
          <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#8a6a3c" floodOpacity="0.18" />
        </filter>
      </defs>

      {/* Floor and walls, with a gap for the door on the front wall. */}
      <rect x="16" y="16" width="268" height="298" rx="6" fill="#fbf4ec" />
      <rect x="24" y="24" width="252" height="282" fill="none" stroke="#efe4d6" strokeWidth="6" />
      <path d="M 156 314 L 16 314 L 16 16 L 284 16 L 284 314 L 236 314" fill="none" stroke="#4b5563" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />

      {/* Door: the open leaf and its swing. */}
      <path d="M 232 314 L 232 248" stroke="#d6a75f" strokeWidth="5" strokeLinecap="round" />
      <path d="M 232 248 A 66 66 0 0 0 166 314" fill="none" stroke="#9ca3af" strokeWidth="1.5" />

      {/* Desk with a laptop and a mouse. */}
      <g filter="url(#office-shadow)">
        <rect x="70" y="56" width="160" height="88" rx="10" fill="url(#office-desk)" stroke="#d6a75f" strokeWidth="1.5" />
      </g>
      {[74, 92, 110, 128].map((y) => (
        <path key={y} d={`M 76 ${y} H 224`} stroke="#c9944a" strokeOpacity="0.12" strokeWidth="1" />
      ))}
      <rect x="120" y="80" width="58" height="40" rx="4" fill="#f2f2f2" stroke="#d4d4d4" strokeWidth="1.5" />
      <rect x="189" y="99" width="12" height="18" rx="6" fill="#f2f2f2" stroke="#d4d4d4" strokeWidth="1.5" />

      {/* The chair, facing the desk: seat, arms, backrest and stem. */}
      <g>
        <rect x="104" y="158" width="18" height="44" rx="9" fill={frame} />
        <rect x="178" y="158" width="18" height="44" rx="9" fill={frame} />
        <rect x="116" y="148" width="68" height="56" rx="14" fill={cushion} />
        <path d="M 118 196 Q 150 186 182 196 L 182 206 Q 182 218 170 218 L 130 218 Q 118 218 118 206 Z" fill={frame} />
        <rect x="144" y="218" width="12" height="10" rx="2" fill="#1f2937" />
      </g>
    </svg>
  );
}
