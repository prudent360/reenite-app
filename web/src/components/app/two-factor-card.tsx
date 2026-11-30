"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { disableTwoFactor, finishTwoFactorSetup, newRecoveryCodes } from "@/lib/actions/two-factor";
import { Badge, Card, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { DotLoader } from "@/components/ui/loader";
import { TextField } from "@/components/ui/form";
import { RecoveryCodes, TwoFactorSetup } from "./two-factor-setup";

type Mode = "idle" | "setup" | "codes-password" | "codes" | "disable";

/** Settings card: switch two-step sign-in on or off, or replace the recovery codes. */
export function TwoFactorCard({ enabled, required }: { enabled: boolean; required: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("idle");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  function reset() {
    setMode("idle");
    setPassword("");
    setError(null);
  }

  function withPassword(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      if (mode === "disable") {
        const result = await disableTwoFactor(password);
        if (result.ok) {
          toast.success(result.message);
          reset();
          router.refresh();
        } else {
          setError(result.errors?.password?.[0] ?? result.message ?? "Couldn't switch it off.");
        }
        return;
      }
      const result = await newRecoveryCodes(password);
      if (result.ok && result.recoveryCodes) {
        setCodes(result.recoveryCodes);
        setPassword("");
        setError(null);
        setMode("codes");
      } else {
        setError(result.errors?.password?.[0] ?? result.message ?? "Couldn't make new codes.");
      }
    });
  }

  return (
    <Card>
      <CardHeader
        title={<span className="inline-flex items-center gap-2"><ShieldCheck className="size-5 text-brand-500" /> Two-step sign-in</span>}
        description="After your password, also type a code from an authenticator app on your phone. A stolen password alone then can't open your account."
        action={enabled ? <Badge tone="success">On</Badge> : <Badge>Off</Badge>}
      />
      <div className="p-5 sm:p-6">
        {mode === "idle" &&
          (enabled ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={() => setMode("codes-password")}>
                New recovery codes
              </Button>
              {!required && (
                <Button variant="ghost" className="text-danger" onClick={() => setMode("disable")}>
                  Turn off
                </Button>
              )}
              {required && <p className="w-full text-[13px] text-muted">Required for staff accounts, so it can&apos;t be switched off.</p>}
            </div>
          ) : (
            <Button onClick={() => setMode("setup")}>Set up two-step sign-in</Button>
          ))}

        {mode === "setup" && (
          <TwoFactorSetup
            onCancel={reset}
            onDone={async () => {
              reset();
              toast.success("Two-step sign-in is on.");
              await finishTwoFactorSetup();
              router.refresh();
            }}
          />
        )}

        {(mode === "codes-password" || mode === "disable") && (
          <form onSubmit={withPassword} className="space-y-4">
            <TextField
              label="Your password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={error ? [error] : undefined}
              hint={mode === "disable" ? "Turning it off makes your account easier to break into." : "Your old recovery codes stop working."}
            />
            <div className="flex gap-2">
              <Button type="submit" variant={mode === "disable" ? "danger" : "primary"} disabled={pending || !password}>
                {pending ? <DotLoader className="text-current" label="Working" /> : mode === "disable" ? "Turn off two-step sign-in" : "Make new codes"}
              </Button>
              <Button type="button" variant="ghost" onClick={reset}>
                Cancel
              </Button>
            </div>
          </form>
        )}

        {mode === "codes" && <RecoveryCodes codes={codes} onDone={reset} />}
      </div>
    </Card>
  );
}
