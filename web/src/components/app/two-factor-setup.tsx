"use client";

import { useEffect, useState, useTransition } from "react";
import QRCode from "qrcode";
import { Copy, Download, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { confirmTwoFactor, startTwoFactor } from "@/lib/actions/two-factor";
import { Alert } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { TextField } from "@/components/ui/form";

type Step = { name: "password" } | { name: "scan"; secret: string; otpauthUrl: string } | { name: "codes"; codes: string[] };

/**
 * Sets up two-step sign-in: confirm the password, scan the QR code with an authenticator app,
 * type the first code, then save the recovery codes. Calls `onDone` once the codes are saved.
 */
export function TwoFactorSetup({ onDone, onCancel }: { onDone: () => void; onCancel?: () => void }) {
  const [step, setStep] = useState<Step>({ name: "password" });
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (step.name !== "scan") return;
    QRCode.toDataURL(step.otpauthUrl, { margin: 1, width: 220, color: { dark: "#10152c", light: "#ffffff" } }).then(setQr);
  }, [step]);

  function start(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await startTwoFactor(password);
      if (result.ok && result.secret && result.otpauthUrl) {
        setError(null);
        setPassword("");
        setStep({ name: "scan", secret: result.secret, otpauthUrl: result.otpauthUrl });
      } else {
        setError(result.errors?.password?.[0] ?? result.message ?? "Couldn't start the setup.");
      }
    });
  }

  function confirm(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await confirmTwoFactor(code.replace(/\s/g, ""));
      if (result.ok && result.recoveryCodes) {
        setError(null);
        setStep({ name: "codes", codes: result.recoveryCodes });
      } else {
        setError(result.errors?.code?.[0] ?? result.message ?? "That code didn't work.");
      }
    });
  }

  if (step.name === "password") {
    return (
      <form onSubmit={start} className="space-y-4">
        <TextField label="Your password" name="password" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} error={error ? [error] : undefined} hint="To check it's really you." />
        <div className="flex gap-2">
          <Button type="submit" disabled={pending || !password}>
            {pending ? <DotLoader className="text-current" label="Checking" /> : "Continue"}
          </Button>
          {onCancel && (
            <Button type="button" variant="ghost" onClick={onCancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    );
  }

  if (step.name === "scan") {
    return (
      <form onSubmit={confirm} className="space-y-5">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
          <li>Install an authenticator app, such as Google Authenticator or Microsoft Authenticator.</li>
          <li>In the app, add an account and scan this QR code.</li>
          <li>Type the 6-digit code it shows.</li>
        </ol>
        <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start">
          <div className="size-[220px] shrink-0 overflow-hidden rounded-xl border border-border bg-white">
            {/* A generated data URL, so next/image has nothing to optimise. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {qr ? <img src={qr} alt="QR code for your authenticator app" className="size-full" /> : <DotLoader label="Making QR code" />}
          </div>
          <div className="min-w-0 space-y-1 text-sm">
            <p className="text-muted">Can&apos;t scan it? Enter this key in the app instead:</p>
            <p className="break-all rounded-lg bg-navy-50 px-3 py-2 font-mono text-[13px] text-foreground">{step.secret.match(/.{1,4}/g)?.join(" ")}</p>
          </div>
        </div>
        <TextField
          label="6-digit code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/[^\d\s]/g, "").slice(0, 7))}
          error={error ? [error] : undefined}
          inputClassName="font-mono text-lg tracking-[0.3em]"
        />
        <Button type="submit" disabled={pending || code.replace(/\s/g, "").length !== 6}>
          {pending ? <DotLoader className="text-current" label="Checking" /> : "Turn on two-step sign-in"}
        </Button>
      </form>
    );
  }

  return <RecoveryCodes codes={step.codes} onDone={onDone} />;
}

/** Shows recovery codes once, with copy and download, and asks the person to confirm they saved them. */
export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [saved, setSaved] = useState(false);
  const text = `Reenite recovery codes\nEach code works once, if you can't use your authenticator app.\n\n${codes.join("\n")}\n`;

  function copy() {
    navigator.clipboard.writeText(text).then(() => toast.success("Recovery codes copied."));
    setSaved(true);
  }

  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
    link.download = "reenite-recovery-codes.txt";
    link.click();
    URL.revokeObjectURL(link.href);
    setSaved(true);
  }

  return (
    <div className="space-y-4">
      <Alert tone="warning" icon={KeyRound} title="Save your recovery codes">
        If you lose your phone, these are the only way into your account without asking us. Each works once. They won&apos;t be shown again.
      </Alert>
      <ul className="grid grid-cols-2 gap-2 rounded-xl bg-navy-50 p-4 font-mono text-sm text-foreground">
        {codes.map((recovery) => (
          <li key={recovery}>{recovery}</li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={copy}>
          <Copy className="size-4" /> Copy
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={download}>
          <Download className="size-4" /> Download
        </Button>
        <Button type="button" size="sm" onClick={onDone} disabled={!saved} title={saved ? undefined : "Copy or download the codes first"}>
          I&apos;ve saved them
        </Button>
      </div>
    </div>
  );
}
