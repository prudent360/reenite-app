"use client";

import { CalendarPlus } from "lucide-react";
import { buttonClasses } from "@/components/ui/button";

type CalendarEvent = {
  /** Stable id, so adding the same booking twice updates one event in Apple Calendar or Outlook. */
  uid: string;
  title: string;
  starts_at: string;
  ends_at: string;
  location: string;
  details: string;
};

/** 2026-11-03T09:00:00Z → 20261103T090000Z */
const compact = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

const escapeIcs = (text: string) => text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

function googleUrl(event: CalendarEvent, details: string): string {
  const params = new URLSearchParams({ action: "TEMPLATE", text: event.title, dates: `${compact(event.starts_at)}/${compact(event.ends_at)}`, location: event.location, details });
  return `https://calendar.google.com/calendar/render?${params}`;
}

function outlookUrl(event: CalendarEvent, details: string): string {
  const params = new URLSearchParams({
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: event.title,
    startdt: new Date(event.starts_at).toISOString(),
    enddt: new Date(event.ends_at).toISOString(),
    location: event.location,
    body: details,
  });
  return `https://outlook.live.com/calendar/0/deeplink/compose?${params}`;
}

/** Downloads an .ics file, which Apple Calendar (and most other calendar apps) opens. */
function downloadIcs(event: CalendarEvent, details: string) {
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Reenite//Bookings//EN",
    "BEGIN:VEVENT",
    `UID:${event.uid}@reenite`,
    `DTSTAMP:${compact(new Date().toISOString())}`,
    `DTSTART:${compact(event.starts_at)}`,
    `DTEND:${compact(event.ends_at)}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `LOCATION:${escapeIcs(event.location)}`,
    `DESCRIPTION:${escapeIcs(details)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT1H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcs(event.title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${event.uid}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}

/** Google, Outlook and Apple calendar buttons for a booking. The current page is linked in the event. */
export function AddToCalendar({ event }: { event: CalendarEvent }) {
  // The page the customer is on (with its private token for guests), so the event links back to it.
  const withLink = () => `${event.details}\nManage your booking: ${window.location.href}`;
  const linkClasses = buttonClasses({ variant: "outline", size: "sm" });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <CalendarPlus className="size-4" /> Add to calendar
      </span>
      <a className={linkClasses} target="_blank" rel="noopener noreferrer" href={googleUrl(event, event.details)} onClick={(click) => (click.currentTarget.href = googleUrl(event, withLink()))}>
        Google
      </a>
      <a className={linkClasses} target="_blank" rel="noopener noreferrer" href={outlookUrl(event, event.details)} onClick={(click) => (click.currentTarget.href = outlookUrl(event, withLink()))}>
        Outlook
      </a>
      <button type="button" className={linkClasses} onClick={() => downloadIcs(event, withLink())}>
        Apple / other
      </button>
    </div>
  );
}
