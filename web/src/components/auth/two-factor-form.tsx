"use client";

import Link from "next/link";
import { use, useActionState, useState } from "react";
import { AlertCircle } from "lucide-react";
import { completeTwoFactor } from "@/lib/actions/auth";
import type { FormState } from "@/lib/types";
import { Alert } from "@/components/ui/card";
import { SubmitButton, TextField } from "@/components/ui/form";

/** Second step of sign-in: the 6-digit code from the authenticator app, or a recovery code. */
export function TwoFactorForm({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next = "" } = use(searchParams);
  const [state, action] = useActionState<FormState, FormData>(completeTwoFactor, {});
  const [mode, setMode] = useState<"code" | "recovery">("code");

  return (
    <form action={action} className="space-y-5" noValidate>
      {state.message && (
        <Alert tone="danger" icon={AlertCircle}>
          {state.message}{" "}
          {state.message.includes("expired") && (
            <Link href="/login" className="font-semibold underline">
              Sign in again
            </Link>
          )}
        </Alert>
      )}
      <input type="hidden" name="next" value={next} />
      <input type="hidden" name="mode" value={mode} />

      {mode === "code" ? (
        <TextField
          key="code"
          label="Code from your authenticator app"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          maxLength={7}
          required
          error={state.errors?.code}
          inputClassName="font-mono text-lg tracking-[0.3em]"
          placeholder="123456"
        />
      ) : (
        <TextField
          key="recovery"
          label="Recovery code"
          name="recovery_code"
          autoComplete="off"
          autoFocus
          required
          error={state.errors?.recovery_code ?? state.errors?.code}
          inputClassName="font-mono"
          placeholder="abcde-12345"
          hint="One of the codes you saved when you set up two-step sign-in. Each works once."
        />
      )}

      <SubmitButton className="w-full" size="lg">
        Continue
      </SubmitButton>
      <button type="button" onClick={() => setMode(mode === "code" ? "recovery" : "code")} className="block w-full text-center text-sm font-semibold text-brand-600 hover:underline">
        {mode === "code" ? "Lost your phone? Use a recovery code" : "Use the code from your app instead"}
      </button>
    </form>
  );
}
