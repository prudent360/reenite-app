"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { EyeOff, Eye } from "lucide-react";
import { PRIVACY_AMOUNTS_KEY, PRIVACY_EVENT, PRIVACY_KEY } from "@/lib/privacy";
import { cn } from "@/lib/utils";

type Privacy = { on: boolean; hideAmounts: boolean };

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
  // The head script (lib/privacy.ts) listens for this and applies the change.
  window.dispatchEvent(new Event(PRIVACY_EVENT));
}

// A string snapshot keeps useSyncExternalStore from seeing a new object on every read.
const snapshot = () => `${read(PRIVACY_KEY) === "1" ? 1 : 0}${read(PRIVACY_AMOUNTS_KEY) === "show" ? 0 : 1}`;

function subscribe(onChange: () => void) {
  window.addEventListener(PRIVACY_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PRIVACY_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const isShortcut = (event: KeyboardEvent) => event.altKey && event.shiftKey && event.code === "KeyP";

/**
 * Header switch for privacy mode: blurs customer names, contact details and (optionally) amounts
 * so the admin can be recorded or shared. Alt + Shift + P toggles it from anywhere in the admin.
 */
export function PrivacyToggle() {
  const value = useSyncExternalStore(subscribe, snapshot, () => null);
  const privacy: Privacy | null = value === null ? null : { on: value[0] === "1", hideAmounts: value[1] === "1" };
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Privacy mode applies to the admin only; leaving it (or arriving) re-checks the page.
    window.dispatchEvent(new Event(PRIVACY_EVENT));
    const onKey = (event: KeyboardEvent) => {
      if (isShortcut(event)) {
        event.preventDefault();
        write(PRIVACY_KEY, read(PRIVACY_KEY) === "1" ? "0" : "1");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.documentElement.removeAttribute("data-privacy");
    };
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const on = privacy?.on ?? false;

  return (
    <div ref={ref} className="relative" data-private-skip>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={on ? "Privacy mode is on" : "Privacy mode"}
        title="Privacy mode (Alt + Shift + P)"
        className={cn(
          "flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold transition",
          on ? "bg-brand-500 px-3 text-white shadow-sm shadow-brand-500/30 hover:bg-brand-600" : "w-10 text-muted hover:bg-surface-muted hover:text-foreground",
        )}
      >
        {on ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
        {on && <span className="hidden sm:inline">Private</span>}
      </button>

      {open && privacy && (
        <div role="dialog" aria-label="Privacy mode" className="absolute right-0 mt-2 w-80 rounded-2xl border border-border bg-surface p-4 shadow-pop">
          <label className="flex cursor-pointer items-start justify-between gap-4">
            <span>
              <span className="block text-sm font-semibold text-foreground">Privacy mode</span>
              <span className="mt-0.5 block text-xs text-muted">Blurs customer names, emails, phone numbers and notes so you can record or share your screen.</span>
            </span>
            <Switch checked={privacy.on} onChange={(checked) => write(PRIVACY_KEY, checked ? "1" : "0")} />
          </label>
          <label className={cn("mt-4 flex cursor-pointer items-start justify-between gap-4", !privacy.on && "opacity-50")}>
            <span>
              <span className="block text-sm font-semibold text-foreground">Hide amounts</span>
              <span className="mt-0.5 block text-xs text-muted">Blurs prices, payments and revenue too.</span>
            </span>
            <Switch checked={privacy.hideAmounts} disabled={!privacy.on} onChange={(checked) => write(PRIVACY_AMOUNTS_KEY, checked ? "hide" : "show")} />
          </label>
          <p className="mt-4 border-t border-border pt-3 text-xs text-muted">
            Shortcut: <kbd className="rounded border border-border px-1 font-mono">Alt</kbd> + <kbd className="rounded border border-border px-1 font-mono">Shift</kbd> +{" "}
            <kbd className="rounded border border-border px-1 font-mono">P</kbd>. It stays on until you turn it off. Text you type isn&apos;t blurred, and it only hides what&apos;s on
            screen, so it isn&apos;t a substitute for staff permissions.
          </p>
        </div>
      )}
    </div>
  );
}

function Switch({ checked, disabled, onChange }: { checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return (
    <span className="relative mt-0.5 inline-flex shrink-0">
      <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
      <span className="h-6 w-10 rounded-full bg-navy-200 transition peer-checked:bg-brand-500 peer-focus-visible:ring-2 peer-focus-visible:ring-brand-500/40 dark:bg-navy-700" />
      <span className="absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
    </span>
  );
}
