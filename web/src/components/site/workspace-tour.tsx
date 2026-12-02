"use client";

import dynamic from "next/dynamic";
import { useCallback, useState } from "react";
import { Box, Map as MapIcon, PlayCircle } from "lucide-react";
import { FloorPlan, SeatLegend } from "@/components/booking/floor-plan";
import { PrivateOfficePlan } from "@/components/booking/private-office-plan";
import { usesFloorPlan } from "@/lib/floor-plan-layout";
import type { TourVideo, WorkspaceTour as Tour } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Three.js is only downloaded when someone opens the 3D view. */
const Workspace3D = dynamic(() => import("./workspace-3d"), {
  ssr: false,
  loading: () => <div className="skeleton size-full" />,
});

type View = "video" | "3d" | "2d";

const VIEWS: { id: View; label: string; icon: typeof Box }[] = [
  { id: "video", label: "Video", icon: PlayCircle },
  { id: "3d", label: "3D", icon: Box },
  { id: "2d", label: "2D plan", icon: MapIcon },
];

/**
 * A look round the workspace: the walkthrough video, a 3D model you can turn, and the flat seating
 * plan, with a switch between them. The 3D and 2D views colour each seat by whether it's free now.
 */
export function WorkspaceTour({ tour, className }: { tour: Tour; className?: string }) {
  const [no3d, setNo3d] = useState(false);
  const hasPlan = usesFloorPlan(tour.seats);
  // The private office has a 2D drawing but no 3D model.
  const office = !hasPlan && tour.space.layout === "private_office";
  const views = VIEWS.filter(({ id }) => {
    if (id === "video") return Boolean(tour.video);
    if (id === "3d") return hasPlan && !no3d;
    return hasPlan || office;
  });
  const [chosen, setChosen] = useState<View>(tour.video ? "video" : hasPlan ? "3d" : "2d");
  // If the chosen view went away (3D not supported on this device), fall back to the next one.
  const view = views.some(({ id }) => id === chosen) ? chosen : (views[0]?.id ?? "2d");
  const onUnsupported = useCallback(() => setNo3d(true), []);

  return (
    <div className={cn("overflow-hidden rounded-2xl border border-border bg-surface shadow-sm", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        {views.length > 1 ? (
          <div role="tablist" aria-label="How to view the workspace" className="inline-flex rounded-full bg-background p-1 ring-1 ring-border">
            {views.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={view === id}
                onClick={() => setChosen(id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold transition",
                  view === id ? "bg-navy-950 text-white shadow-sm" : "text-muted hover:text-foreground",
                )}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </div>
        ) : (
          <span className="text-sm font-semibold text-foreground">{views[0]?.label}</span>
        )}
        {hasPlan && tour.free !== null && view !== "video" && (
          <p className="text-[13px] text-muted">
            <span className="font-semibold text-foreground">{tour.free}</span> of {tour.seats.length} seats free right now
          </p>
        )}
      </div>

      <div role="tabpanel">
        {view === "video" && tour.video && <VideoPlayer video={tour.video} title={`${tour.space.name} walkthrough`} poster={tour.space.photo_url} />}
        {view === "3d" && (
          <div className="h-[380px] sm:h-[520px]">
            <Workspace3D seats={tour.seats} onUnsupported={onUnsupported} />
          </div>
        )}
        {view === "2d" && (
          <div className="p-4 sm:p-6">
            {office ? (
              <div className="flex flex-col items-center gap-3 py-2">
                <PrivateOfficePlan label={tour.space.name} className="max-w-[320px]" />
                <p className="text-center text-sm text-muted">A desk, a chair and a door that closes. You book the whole room.</p>
              </div>
            ) : (
              <FloorPlan seats={tour.seats} />
            )}
          </div>
        )}
        {view === "3d" && <SeatLegend picking={false} className="border-t border-border px-4 py-3" />}
      </div>
    </div>
  );
}

function VideoPlayer({ video, title, poster }: { video: TourVideo; title: string; poster: string | null }) {
  if (video.provider === "file") {
    return (
      <video src={video.url} poster={poster ?? undefined} controls playsInline preload="metadata" className="aspect-video w-full bg-black" />
    );
  }
  return (
    <iframe
      src={video.url}
      title={title}
      loading="lazy"
      allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
      referrerPolicy="strict-origin-when-cross-origin"
      className="aspect-video w-full bg-black"
    />
  );
}
