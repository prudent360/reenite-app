"use server";

import { refresh } from "next/cache";
import { api, toFormState } from "@/lib/api";
import type { FormState } from "@/lib/types";

export async function startTwoFactor(password: string): Promise<FormState & { secret?: string; otpauthUrl?: string }> {
  try {
    const { data } = await api<{ data: { secret: string; otpauth_url: string } }>("/profile/two-factor", { method: "POST", body: { password } });
    return { ok: true, secret: data.secret, otpauthUrl: data.otpauth_url };
  } catch (error) {
    return toFormState(error);
  }
}

export async function confirmTwoFactor(code: string): Promise<FormState & { recoveryCodes?: string[] }> {
  try {
    const { message, recovery_codes } = await api<{ message: string; recovery_codes: string[] }>("/profile/two-factor/confirm", { method: "POST", body: { code } });
    return { ok: true, message, recoveryCodes: recovery_codes };
  } catch (error) {
    return toFormState(error);
  }
}

export async function newRecoveryCodes(password: string): Promise<FormState & { recoveryCodes?: string[] }> {
  try {
    const { message, recovery_codes } = await api<{ message: string; recovery_codes: string[] }>("/profile/two-factor/recovery-codes", { method: "POST", body: { password } });
    return { ok: true, message, recoveryCodes: recovery_codes };
  } catch (error) {
    return toFormState(error);
  }
}

export async function disableTwoFactor(password: string): Promise<FormState> {
  try {
    const { message } = await api<{ message: string }>("/profile/two-factor", { method: "DELETE", body: { password } });
    refresh();
    return { ok: true, message };
  } catch (error) {
    return toFormState(error);
  }
}

/** After setup finishes: refreshes so the page sees two-step sign-in is on. */
export async function finishTwoFactorSetup(): Promise<void> {
  refresh();
}
