"use server";

import { refresh, updateTag } from "next/cache";
import { api, apiUpload, toFormState } from "@/lib/api";
import { BOOKING_SETTINGS_TAG } from "@/lib/booking";
import type { Booking, BookingQuote, BookingSettings, DayAvailability, FormState, PassHolder, Payment, SeatMap, Space, StaffBookingQuote, StaffBookingSettlement } from "@/lib/types";

export type BookingInput = {
  space: string;
  date: string;
  start_time: string | null;
  rate_unit: string;
  quantity: number;
  seats: number;
  /** Chosen seats on a hot desk with named seats; empty means "any free seat". */
  seat_ids?: number[];
  addons: { id: number; quantity: number }[];
  use_pass: boolean;
  /** Spaces booked by package: the chosen package (rate_unit "package", quantity 1). */
  package_id?: number | null;
  /** Games spaces (the PS5): the chosen game, priced per hour. */
  game_id?: number | null;
  /** A discount code, priced in the quote and applied to the invoice when the booking is held. */
  coupon_code?: string | null;
};

type Result<T> = FormState & { data?: T };

/* ---------- Booking a space ---------- */

/** A space with everything the Time step needs: rates, extras and its cancellation policy. */
export async function getSpace(slug: string): Promise<Result<Space>> {
  try {
    const { data } = await api<{ data: Space }>(`/workspace/spaces/${encodeURIComponent(slug)}`, { anonymous: true });
    return { ok: true, data };
  } catch (error) {
    return toFormState(error);
  }
}

export async function getAvailability(space: string, date: string, seats: number): Promise<Result<DayAvailability>> {
  try {
    const { data } = await api<{ data: DayAvailability }>(`/workspace/spaces/${encodeURIComponent(space)}/availability?${new URLSearchParams({ date, seats: String(seats) })}`);
    return { ok: true, data };
  } catch (error) {
    return toFormState(error);
  }
}

/** Which seats are free for the chosen time (hot desks with named seats). */
export async function getSeatMap(space: string, window: { date: string; start_time: string | null; rate_unit: string; quantity: number }): Promise<Result<SeatMap>> {
  try {
    const query = new URLSearchParams({ date: window.date, rate_unit: window.rate_unit, quantity: String(window.quantity), ...(window.start_time ? { start_time: window.start_time } : {}) });
    const { data } = await api<{ data: SeatMap }>(`/workspace/spaces/${encodeURIComponent(space)}/seats?${query}`);
    return { ok: true, data };
  } catch (error) {
    return toFormState(error);
  }
}

/** Prices the booking. Signed-in customers see their membership discount and pass. */
export async function getQuote(input: BookingInput): Promise<Result<BookingQuote>> {
  try {
    const { data } = await api<{ data: BookingQuote }>("/bookings/quote", { method: "POST", body: input });
    return { ok: true, data };
  } catch (error) {
    return toFormState(error);
  }
}

/** Holds the slot. Returns the booking and its private token, which the booking page needs for guests. */
export async function createBooking(
  input: BookingInput & { notes: string; name?: string; email?: string; phone?: string },
): Promise<Result<{ reference: string; token: string }>> {
  try {
    const result = await api<{ data: Booking; token: string }>("/bookings", { method: "POST", body: input });
    return { ok: true, data: { reference: result.data.reference, token: result.token } };
  } catch (error) {
    return toFormState(error);
  }
}

/** Starts an online payment; the client then sends the browser to the gateway's checkout. */
export async function payBooking(reference: string, token: string, gateway: string): Promise<Result<{ reference: string; redirect_url: string }>> {
  try {
    const data = await api<{ reference: string; redirect_url: string }>(`/bookings/${reference}/pay`, { method: "POST", body: { gateway, token } });
    return { ok: true, data };
  } catch (error) {
    return toFormState(error);
  }
}

export async function submitBookingTransfer(reference: string, token: string, _prev: FormState, formData: FormData): Promise<FormState> {
  const values = { sender_name: String(formData.get("sender_name") ?? ""), transferred_on: String(formData.get("transferred_on") ?? "") };
  const proof = formData.get("proof");

  const form = new FormData();
  // The receipt is optional: only sent when one was chosen.
  if (proof instanceof File && proof.size > 0) {
    form.set("proof", proof, proof.name);
  }
  form.set("sender_name", values.sender_name);
  form.set("transferred_on", values.transferred_on);
  form.set("token", token);

  try {
    await apiUpload<{ data: Payment }>(`/bookings/${reference}/bank-transfer`, form);
  } catch (error) {
    return toFormState(error, values);
  }
  refresh();
  return { ok: true, message: "Thanks! We'll confirm your transfer and your booking shortly." };
}

export async function cancelBooking(reference: string, token: string, reason: string): Promise<FormState> {
  try {
    await api(`/bookings/${reference}/cancel`, { method: "POST", body: { token, reason: reason || null } });
  } catch (error) {
    return toFormState(error);
  }
  refresh();
  return { ok: true, message: "Your booking is cancelled." };
}

/* ---------- Passes and memberships ---------- */

export async function buyPlan(kind: "passes" | "memberships", planId: number): Promise<Result<{ invoice_id: number }>> {
  try {
    const data = await api<{ invoice_id: number }>(`/plans/${kind}`, {
      method: "POST",
      body: kind === "passes" ? { pass_plan_id: planId } : { membership_plan_id: planId },
    });
    return { ok: true, data };
  } catch (error) {
    return toFormState(error);
  }
}

/* ---------- Admin ---------- */

async function adminCall(path: string, body: object | undefined, message: string): Promise<FormState> {
  try {
    await api(path, { method: "POST", body });
  } catch (error) {
    return toFormState(error);
  }
  refresh();
  return { ok: true, message };
}

/* ---------- Staff adding a booking for a customer ---------- */

export type StaffBookingInput = {
  space: string;
  date: string;
  start_time: string | null;
  rate_unit: string;
  quantity: number;
  seats: number;
  addons: { id: number; quantity: number }[];
  use_pass: boolean;
  package_id: number | null;
  game_id: number | null;
  customer_id: number | null;
};

/** Prices the booking for that customer; the time may be in the past. */
export async function getStaffBookingQuote(input: StaffBookingInput): Promise<Result<StaffBookingQuote>> {
  try {
    const { data } = await api<{ data: StaffBookingQuote }>("/admin/bookings/new/quote", { method: "POST", body: input });
    return { ok: true, data };
  } catch (error) {
    return toFormState(error);
  }
}

export async function createStaffBooking(
  input: StaffBookingInput & {
    /** Someone without an account: they get a guest record, as when they book on the site. */
    customer: { name: string; email: string; phone: string | null } | null;
    settlement: StaffBookingSettlement;
    notify_customer: boolean;
    payment_note: string | null;
    paid_on: string | null;
    notes: string | null;
  },
): Promise<Result<{ reference: string }>> {
  try {
    const { data } = await api<{ data: Booking }>("/admin/bookings", { method: "POST", body: input });
    refresh();
    return { ok: true, data: { reference: data.reference } };
  } catch (error) {
    return toFormState(error);
  }
}

export async function checkInByCode(code: string): Promise<Result<Booking>> {
  try {
    const { data } = await api<{ data: Booking }>("/admin/bookings/check-in", { method: "POST", body: { code } });
    refresh();
    return { ok: true, data, message: `${data.customer?.name ?? "Guest"} is checked in to ${data.space_name}.` };
  } catch (error) {
    return toFormState(error);
  }
}

/** Front desk: customers with an active pass, by name, email or phone. */
export async function findPassHolders(search: string): Promise<PassHolder[]> {
  try {
    const { data } = await api<{ data: PassHolder[] }>(`/admin/bookings/pass-holders?search=${encodeURIComponent(search)}`);
    return data;
  } catch {
    return [];
  }
}

/** Front desk: books today on the customer's pass and checks them in. */
export async function checkInWithPass(passId: number): Promise<Result<Booking>> {
  try {
    const { data } = await api<{ data: Booking }>(`/admin/bookings/pass-check-in/${passId}`, { method: "POST" });
    refresh();
    return { ok: true, data, message: `${data.customer?.name ?? "Customer"} is checked in to ${data.space_name} on their pass.` };
  } catch (error) {
    return toFormState(error);
  }
}

export async function checkInBooking(reference: string): Promise<FormState> {
  return adminCall(`/admin/bookings/${reference}/check-in`, undefined, "Checked in.");
}

/** Ends a session in progress now; the customer gets the "session ended" message. */
export async function endSession(reference: string): Promise<FormState> {
  return adminCall(`/admin/bookings/${reference}/end`, undefined, "Session ended. The customer has been told.");
}

/** The customer never turned up: frees the rest of the time. Nothing is refunded. */
export async function markBookingNoShow(reference: string): Promise<FormState> {
  return adminCall(`/admin/bookings/${reference}/no-show`, undefined, "Marked as a no-show. The space is free again.");
}

export async function approveBooking(reference: string): Promise<FormState> {
  return adminCall(`/admin/bookings/${reference}/approve`, undefined, "Booking approved. The customer has been asked to pay.");
}

export async function declineBooking(reference: string, reason: string): Promise<FormState> {
  return adminCall(`/admin/bookings/${reference}/decline`, { reason }, "Booking request declined.");
}

/** The money is in the account: confirms the booking and sends the customer a receipt. */
/** `proof` is an optional receipt staff attach (e.g. the bank alert) when the customer didn't send one. */
export async function approveBookingTransfer(reference: string, note: string, proof: File | null = null): Promise<FormState> {
  const path = `/admin/bookings/${encodeURIComponent(reference)}/transfer/approve`;
  const message = "Transfer approved. The booking is confirmed and the customer has their receipt.";
  if (!proof) return adminCall(path, { note: note || null }, message);

  const form = new FormData();
  if (note) form.set("note", note);
  form.set("proof", proof, proof.name);
  try {
    await apiUpload(path, form);
  } catch (error) {
    return toFormState(error);
  }
  refresh();
  return { ok: true, message };
}

export async function rejectBookingTransfer(reference: string, reason: string): Promise<FormState> {
  return adminCall(`/admin/bookings/${encodeURIComponent(reference)}/transfer/reject`, { reason }, "Transfer rejected. The customer has been emailed the reason.");
}

/** The space's seats for a booking's time, with which ones it holds now (staff moving a booking). */
export async function getBookingSeats(reference: string): Promise<Result<SeatMap>> {
  try {
    const { data } = await api<{ data: SeatMap }>(`/admin/bookings/${encodeURIComponent(reference)}/seats`);
    return { ok: true, data };
  } catch (error) {
    return toFormState(error);
  }
}

export async function moveBookingSeats(reference: string, seatIds: number[]): Promise<FormState> {
  try {
    await api(`/admin/bookings/${encodeURIComponent(reference)}/seats`, { method: "PUT", body: { seat_ids: seatIds } });
    refresh();
    return { ok: true, message: "Seat changed." };
  } catch (error) {
    return toFormState(error);
  }
}

export async function cancelBookingAsStaff(reference: string, reason: string, refundPercent: number): Promise<FormState> {
  return adminCall(`/admin/bookings/${reference}/cancel`, { reason, refund_percent: refundPercent }, "Booking cancelled.");
}

/** Moves a booking to a new date or start time; same space, length and price. */
export async function rescheduleBooking(reference: string, input: { date: string; start_time: string | null; notify: boolean }): Promise<FormState> {
  try {
    await api(`/admin/bookings/${reference}/reschedule`, { method: "PUT", body: input });
  } catch (error) {
    return toFormState(error);
  }
  refresh();
  return { ok: true, message: input.notify ? "Booking moved. The customer has been emailed the new time." : "Booking moved." };
}

export type BulkBookingAction = "check_in" | "no_show" | "end" | "cancel";

/** Runs one action on several bookings; ones it doesn't apply to are skipped and named in the message. */
export async function bulkBookingAction(ids: number[], action: BulkBookingAction, cancel?: { reason: string; refund_percent: number }): Promise<FormState & { done?: number }> {
  try {
    const result = await api<{ done: number; message: string }>("/admin/bookings/bulk/action", { method: "POST", body: { ids, action, ...cancel } });
    refresh();
    return { ok: result.done > 0, message: result.message, done: result.done };
  } catch (error) {
    return toFormState(error);
  }
}

/** Messages the people behind the selected bookings, once each. */
export async function messageBookingCustomers(ids: number[], input: { subject: string; message: string; channels: ("email" | "whatsapp" | "sms")[] }): Promise<FormState> {
  try {
    const result = await api<{ message: string }>("/admin/bookings/bulk/message", { method: "POST", body: { ids, ...input } });
    return { ok: true, message: result.message };
  } catch (error) {
    return toFormState(error);
  }
}

export async function saveBookingSettings(input: BookingSettings): Promise<Result<BookingSettings>> {
  try {
    const result = await api<{ data: BookingSettings; message: string }>("/admin/settings/workspace", { method: "PUT", body: input });
    // Every "Book a space" link on the site reads this.
    updateTag(BOOKING_SETTINGS_TAG);
    refresh();
    return { ok: true, data: result.data, message: result.message };
  } catch (error) {
    return toFormState(error);
  }
}

/* ---------- Discount codes on a held booking ---------- */

export async function applyBookingCoupon(reference: string, token: string, code: string): Promise<FormState> {
  try {
    await api(`/bookings/${reference}/coupon`, { method: "POST", body: { code, token } });
  } catch (error) {
    return toFormState(error);
  }
  refresh();
  return { ok: true, message: "Discount applied." };
}

export async function removeBookingCoupon(reference: string, token: string): Promise<FormState> {
  try {
    await api(`/bookings/${reference}/coupon?${new URLSearchParams({ token })}`, { method: "DELETE" });
  } catch (error) {
    return toFormState(error);
  }
  refresh();
  return { ok: true, message: "Discount removed." };
}

/** Staff have the money already (transfer, cash or POS): confirms the booking. Receipt optional. */
export async function recordBookingPayment(reference: string, form: FormData): Promise<FormState> {
  try {
    await apiUpload(`/admin/bookings/${encodeURIComponent(reference)}/payment`, form);
  } catch (error) {
    return toFormState(error);
  }
  refresh();
  return { ok: true, message: "Payment recorded. The booking is confirmed and the customer has their receipt." };
}
