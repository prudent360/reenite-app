"use client";

import { useEffect, useState, useTransition } from "react";
import { BadgeCheck, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { sendPhoneCode, verifyPhone } from "@/lib/actions/profile";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";

/**
 * Shows whether the saved phone number is verified, and lets the person prove it with a texted code.
 * Hidden when there's no number, or when texts can't be sent.
 */
export function PhoneVerification({ phone, verified, available }: { phone: string | null; verified: boolean; available: boolean }) {
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [sending, startSending] = useTransition();
  const [checking, startChecking] = useTransition();

  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((seconds) => seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  if (!phone) return null;

  if (verified) {
    return (
      <p className="flex items-center gap-1.5 text-sm font-medium text-success">
        <BadgeCheck className="size-4" /> {phone} is verified.
      </p>
    );
  }
  if (!available) return null;

  function send() {
    startSending(async () => {
      const result = await sendPhoneCode();
      if (result.ok) {
        setSent(true);
        setError(null);
        setWait(result.resendIn ?? 60);
        toast.success(result.message);
      } else {
        setError(result.errors?.phone?.[0] ?? result.message ?? "Couldn't send a code.");
      }
    });
  }

  function check(event: React.FormEvent) {
    event.preventDefault();
    startChecking(async () => {
      const result = await verifyPhone(code.trim());
      if (result.ok) {
        toast.success(result.message);
      } else {
        setError(result.errors?.code?.[0] ?? result.message ?? "That code didn't work.");
      }
    });
  }

  return (
    <div className="rounded-xl border border-warning/30 bg-warning-soft/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          <ShieldAlert className="size-4 text-warning" /> {phone} isn&apos;t verified yet.
        </p>
        <Button type="button" variant="outline" size="sm" onClick={send} disabled={sending || wait > 0}>
          {sending ? <DotLoader className="text-current" label="Sending" /> : wait > 0 ? `Send again in ${wait}s` : sent ? "Send a new code" : "Text me a code"}
        </Button>
      </div>
      {sent && (
        <form onSubmit={check} className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="6-digit code"
            aria-label="Verification code"
            className="h-10 flex-1 rounded-xl border border-border bg-surface px-3 font-mono text-lg tracking-[0.3em] text-foreground placeholder:font-sans placeholder:text-sm placeholder:tracking-normal focus:border-brand-500 focus:outline-none"
          />
          <Button type="submit" size="sm" className="h-10" disabled={checking || code.length !== 6}>
            {checking ? <DotLoader className="text-current" label="Checking" /> : "Verify"}
          </Button>
        </form>
      )}
      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}
