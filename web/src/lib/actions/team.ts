"use server";

import { cookies } from "next/headers";
import { refresh } from "next/cache";
import { MEMBER_TOKEN_COOKIE, TOKEN_COOKIE, api, toFormState } from "@/lib/api";
import { setMemberTokenAside, setSessionToken } from "@/lib/session";
import type { FormState, SharedAccount, TeamMember } from "@/lib/types";

type Result<T> = FormState & { data?: T };

async function teamCall(call: () => Promise<{ data: TeamMember[]; message: string }>): Promise<Result<TeamMember[]>> {
  try {
    const { data, message } = await call();
    refresh();
    return { ok: true, data, message };
  } catch (error) {
    return toFormState(error);
  }
}

export async function inviteTeamMember(email: string, role: string) {
  return teamCall(() => api("/team", { method: "POST", body: { email, role } }));
}

export async function changeTeamRole(id: number, role: string) {
  return teamCall(() => api(`/team/${id}`, { method: "PUT", body: { role } }));
}

export async function removeTeamMember(id: number) {
  return teamCall(() => api(`/team/${id}`, { method: "DELETE" }));
}

export async function acceptTeamInvitation(token: string): Promise<Result<SharedAccount[]>> {
  try {
    const { data, message } = await api<{ data: SharedAccount[]; message: string }>(`/team/invitations/${encodeURIComponent(token)}/accept`, { method: "POST" });
    return { ok: true, data, message };
  } catch (error) {
    return toFormState(error);
  }
}

export async function leaveSharedAccount(id: number): Promise<FormState> {
  try {
    await api(`/team/shared/${id}`, { method: "DELETE" });
  } catch (error) {
    return toFormState(error);
  }
  refresh();
  return { ok: true, message: "You no longer have access to that account." };
}

/**
 * Opens an account shared with this person: their own token is kept aside and the browser now uses
 * a short-lived token for the owner's account. The caller does a full page load to `href`.
 */
export async function openSharedAccount(id: number): Promise<FormState & { href?: string }> {
  const ownToken = (await cookies()).get(TOKEN_COOKIE)?.value;
  if (!ownToken) return { ok: false, message: "Your session has expired. Please sign in again." };

  let token: string;
  try {
    ({ token } = await api<{ token: string }>(`/team/shared/${id}/open`, { method: "POST" }));
  } catch (error) {
    return toFormState(error);
  }

  await setMemberTokenAside(ownToken);
  await setSessionToken(token);
  return { ok: true, href: "/dashboard" };
}

/** Leaves the shared account and puts the member's own session back. Returns where to go. */
export async function backToMyAccount(): Promise<string> {
  const store = await cookies();
  const ownToken = store.get(MEMBER_TOKEN_COOKIE)?.value;
  try {
    await api("/auth/team-access", { method: "DELETE" });
  } catch {
    // The shared session may already have ended; restoring their own session is what matters.
  }

  store.delete(MEMBER_TOKEN_COOKIE);
  if (!ownToken) {
    store.delete(TOKEN_COOKIE);
    return "/login";
  }
  await setSessionToken(ownToken);
  return "/dashboard/team";
}
