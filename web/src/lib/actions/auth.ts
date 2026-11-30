"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MEMBER_TOKEN_COOKIE, STAFF_TOKEN_COOKIE, TWO_FACTOR_COOKIE, api, toFormState } from "@/lib/api";
import { backToMyAccount } from "@/lib/actions/team";
import { backToAdmin } from "@/lib/actions/staff-session";
import { clearSessionToken, homeFor, setSessionToken } from "@/lib/session";
import type { FormState, User } from "@/lib/types";

type TokenResponse = { token: string; user: User };
type LoginResponse = TokenResponse | { two_factor: true; challenge: string };

function field(formData: FormData, name: string): string {
  return String(formData.get(name) ?? "").trim();
}

/** Only allow same-site relative redirects after login. */
function safeNext(value: string, fallback: string): string {
  return value.startsWith("/") && !value.startsWith("//") ? value : fallback;
}

export async function login(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: field(formData, "email") };
  let result: LoginResponse;

  try {
    result = await api<LoginResponse>("/auth/login", {
      method: "POST",
      anonymous: true,
      body: { ...values, password: String(formData.get("password") ?? ""), device_name: "web" },
    });
  } catch (error) {
    return toFormState(error, values);
  }

  if ("two_factor" in result) {
    (await cookies()).set(TWO_FACTOR_COOKIE, result.challenge, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 10 * 60,
    });
    const next = field(formData, "next");
    redirect(next ? `/two-factor?${new URLSearchParams({ next })}` : "/two-factor");
  }

  return finishSignIn(result, field(formData, "next"));
}

/** Second step of sign-in: the code from the authenticator app, or a recovery code. */
export async function completeTwoFactor(_prev: FormState, formData: FormData): Promise<FormState> {
  const store = await cookies();
  const challenge = store.get(TWO_FACTOR_COOKIE)?.value;
  if (!challenge) return { ok: false, message: "This sign-in has expired. Please enter your email and password again." };

  const recovery = formData.get("mode") === "recovery";
  let result: TokenResponse;
  try {
    result = await api<TokenResponse>("/auth/two-factor-challenge", {
      method: "POST",
      anonymous: true,
      body: recovery ? { challenge, recovery_code: field(formData, "recovery_code") } : { challenge, code: field(formData, "code").replace(/\s/g, "") },
    });
  } catch (error) {
    return toFormState(error);
  }

  store.delete(TWO_FACTOR_COOKIE);
  return finishSignIn(result, field(formData, "next"));
}

async function finishSignIn(result: TokenResponse, nextField: string): Promise<never> {
  await setSessionToken(result.token);
  // A fresh sign-in replaces any staff or team session that was kept aside.
  const store = await cookies();
  store.delete(STAFF_TOKEN_COOKIE);
  store.delete(MEMBER_TOKEN_COOKIE);
  if (result.user.must_change_password) {
    redirect("/choose-password");
  }
  if (result.user.must_set_up_two_factor) {
    redirect("/two-factor/setup");
  }
  const home = homeFor(result.user);
  const next = safeNext(nextField, home);
  // Customers can't use admin links and staff don't use the customer dashboard.
  const crossesArea = /^\/(admin|dashboard)/.test(next) && !next.startsWith(home);
  redirect(crossesArea ? home : next);
}

export async function register(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    name: field(formData, "name"),
    email: field(formData, "email").toLowerCase(),
    phone: field(formData, "phone"),
  };

  let result: TokenResponse;
  try {
    result = await api<TokenResponse>("/auth/register", {
      method: "POST",
      anonymous: true,
      body: {
        ...values,
        phone: values.phone || null,
        password: String(formData.get("password") ?? ""),
        password_confirmation: String(formData.get("password_confirmation") ?? ""),
        device_name: "web",
        referral_code: field(formData, "referral_code") || null,
      },
    });
  } catch (error) {
    return toFormState(error, values);
  }

  await setSessionToken(result.token);
  redirect(safeNext(field(formData, "next"), "/dashboard?welcome=1"));
}

/**
 * Revokes the token and clears the cookie. The caller does a full page load afterwards,
 * because Next keeps visited pages mounted (hidden) and the old account's data must not linger.
 */
export async function logout(): Promise<void> {
  // Signing out while signed in as a customer goes back to the staff member's own session.
  if ((await cookies()).has(STAFF_TOKEN_COOKIE)) {
    await backToAdmin();
    return;
  }
  // Likewise for a team member using someone else's account.
  if ((await cookies()).has(MEMBER_TOKEN_COOKIE)) {
    await backToMyAccount();
    return;
  }
  try {
    await api("/auth/logout", { method: "POST" });
  } catch {
    // The token may already be expired; clearing the cookie is what matters.
  }
  await clearSessionToken();
}

export async function forgotPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: field(formData, "email") };
  try {
    const { message } = await api<{ message: string }>("/auth/forgot-password", {
      method: "POST",
      anonymous: true,
      body: values,
    });
    return { ok: true, message, values };
  } catch (error) {
    return toFormState(error, values);
  }
}

export async function resetPassword(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = { email: field(formData, "email"), token: field(formData, "token") };
  try {
    const { message } = await api<{ message: string }>("/auth/reset-password", {
      method: "POST",
      anonymous: true,
      body: {
        ...values,
        password: String(formData.get("password") ?? ""),
        password_confirmation: String(formData.get("password_confirmation") ?? ""),
      },
    });
    return { ok: true, message, values };
  } catch (error) {
    return toFormState(error, values);
  }
}

export async function resendVerification(): Promise<FormState> {
  try {
    const { message } = await api<{ message: string }>("/auth/email/resend", { method: "POST" });
    return { ok: true, message };
  } catch (error) {
    return toFormState(error);
  }
}
