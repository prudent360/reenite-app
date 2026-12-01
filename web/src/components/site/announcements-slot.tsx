import { getAnnouncements } from "@/lib/announcements";
import { Announcements } from "./announcements";

/** Loads what's showing now for the website or the dashboard; renders nothing when there's none. */
export async function AnnouncementsSlot({ where, className }: { where: "site" | "dashboard"; className?: string }) {
  const items = await getAnnouncements(where);
  return <Announcements items={items} className={className} />;
}
