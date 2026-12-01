"use client";

import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { AlertTriangle, CircleCheck, Info, Megaphone, X } from "lucide-react";
import type { Announcement } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/*
 * Announcements staff publish from Admin > Settings. Banners sit across the top and can be closed;
 * a pop-up shows once per person. Closed ones are remembered in this browser, per version, so an
 * edited announcement shows again.
 */

const STORAGE_KEY = "reenite:announcements:closed";
const CHANGED = "reenite:announcements:changed";

function readClosed(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(CHANGED, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(CHANGED, callback);
  };
}

function close(item: Announcement) {
  try {
    const closed: string[] = JSON.parse(readClosed());
    // Only the latest 50 are kept, so the list never grows without end.
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...closed.filter((key) => key !== keyFor(item)), keyFor(item)].slice(-50)));
  } catch {
    // Private browsing without storage: it simply shows again next time.
  }
  window.dispatchEvent(new Event(CHANGED));
}

const keyFor = (item: Announcement) => `${item.id}:${item.version}`;

const TONES = {
  info: { bar: "bg-navy-900 text-white", icon: Megaphone, iconClass: "text-brand-300", link: "bg-white text-navy-900 hover:bg-white/90", badge: "bg-brand-50 text-brand-600" },
  success: { bar: "bg-success-soft text-foreground", icon: CircleCheck, iconClass: "text-success", link: "bg-success text-white hover:brightness-110", badge: "bg-success-soft text-success" },
  warning: { bar: "bg-warning-soft text-foreground", icon: AlertTriangle, iconClass: "text-warning", link: "bg-navy-900 text-white hover:bg-navy-800", badge: "bg-warning-soft text-warning" },
  danger: { bar: "bg-danger-soft text-foreground", icon: AlertTriangle, iconClass: "text-danger", link: "bg-danger text-white hover:brightness-110", badge: "bg-danger-soft text-danger" },
} as const;

export function Announcements({ items, className }: { items: Announcement[]; className?: string }) {
  // Null on the server and before hydration, so nothing someone already closed flashes up.
  const closedJson = useSyncExternalStore(subscribe, readClosed, () => null);
  if (closedJson === null || items.length === 0) return null;

  const closed = new Set<string>(JSON.parse(closedJson));
  const open = items.filter((item) => !closed.has(keyFor(item)));
  const banners = open.filter((item) => item.style === "banner");
  // One pop-up at a time; the next shows after this one is closed.
  const popup = open.find((item) => item.style === "popup");

  return (
    <>
      {banners.length > 0 && (
        <div className={cn("space-y-px", className)}>
          {banners.map((item) => (
            <Banner key={keyFor(item)} item={item} />
          ))}
        </div>
      )}
      {popup && <Popup key={keyFor(popup)} item={popup} />}
    </>
  );
}

function Banner({ item }: { item: Announcement }) {
  const tone = TONES[item.tone];
  const Icon = tone.icon;
  return (
    <div role="region" aria-label="Announcement" className={cn("relative px-4 py-2.5 sm:px-6", tone.bar)}>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-1.5 pr-8 text-center text-sm">
        <p className="flex items-center gap-2">
          <Icon className={cn("size-4 shrink-0", tone.iconClass)} aria-hidden />
          <span>
            <span className="font-semibold">{item.title}</span>
            {item.body && <span className="opacity-85"> {item.body}</span>}
          </span>
        </p>
        {item.link_url && item.link_text && (
          <AnnouncementLink href={item.link_url} className={cn("inline-flex h-7 items-center rounded-lg px-3 text-xs font-semibold", tone.link)}>
            {item.link_text}
          </AnnouncementLink>
        )}
      </div>
      <button type="button" onClick={() => close(item)} aria-label="Close announcement" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 opacity-70 hover:opacity-100">
        <X className="size-4" />
      </button>
    </div>
  );
}

function Popup({ item }: { item: Announcement }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const tone = TONES[item.tone];
  const Icon = item.tone === "info" ? Info : tone.icon;

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialog}
      onClose={() => close(item)}
      onClick={(event) => event.target === dialog.current && dialog.current?.close()}
      aria-labelledby={`announcement-${item.id}`}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-border bg-surface p-0 text-foreground shadow-pop backdrop:bg-navy-950/50"
    >
      <div className="p-6">
        <span className={cn("flex size-11 items-center justify-center rounded-full", tone.badge)}>
          <Icon className="size-5" />
        </span>
        <h2 id={`announcement-${item.id}`} className="mt-4 text-xl font-bold">
          {item.title}
        </h2>
        {item.body && <p className="mt-2 whitespace-pre-line leading-relaxed text-muted">{item.body}</p>}
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <Button variant={item.link_url ? "ghost" : "primary"} onClick={() => dialog.current?.close()}>
            {item.link_url ? "Close" : "Got it"}
          </Button>
          {item.link_url && item.link_text && (
            <AnnouncementLink href={item.link_url} onClick={() => close(item)} className="inline-flex h-10 items-center rounded-xl bg-brand-500 px-4 text-sm font-semibold text-white hover:bg-brand-600">
              {item.link_text}
            </AnnouncementLink>
          )}
        </div>
      </div>
    </dialog>
  );
}

/** Pages on this site open in place; other addresses open in a new tab. */
function AnnouncementLink({ href, className, onClick, children }: { href: string; className: string; onClick?: () => void; children: React.ReactNode }) {
  return href.startsWith("/") ? (
    <Link href={href} onClick={onClick} className={className}>
      {children}
    </Link>
  ) : (
    <a href={href} onClick={onClick} target="_blank" rel="noopener noreferrer" className={className}>
      {children}
    </a>
  );
}
