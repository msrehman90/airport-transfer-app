"use client";

import { publicEnv } from "../env";
import type { DocumentKind, DriverApplication, DriverDetails } from "../driver-application";
import { evaluateCancellation, type CancellationDecision } from "../policy";
import type { Account, AccountRole, Booking, BookingStatus, BookingView, Driver, DriverRide, FlatRate, FleetVehicle, FlightStatusResult, QuoteResult, VehicleClass } from "../types";
import { contactMatches, type BookingInput, type TripInput } from "../validation";
import {
  demoCatalog,
  demoFindByRef,
  demoInsertBooking,
  demoUpdateBooking,
} from "./demo-store";

/** True when bookings are stored in the database; false = LocalStorage demo. */
export const LIVE_DATA = publicEnv.liveData;

export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;
  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      credentials: "same-origin",
    });
  } catch {
    throw new ApiError("Network error — check your connection and try again.", 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; fieldErrors?: Record<string, string> };
  if (!res.ok) throw new ApiError(data.error || `Request failed (${res.status})`, res.status, data.fieldErrors ?? {});
  return data;
}

/* --------------------------------- Catalog --------------------------------- */

export interface Catalog {
  vehicleClasses: VehicleClass[];
  flatRates: FlatRate[];
}

export async function fetchCatalog(): Promise<Catalog> {
  if (!LIVE_DATA) return demoCatalog();
  return request<Catalog>("/api/catalog");
}

/* ---------------------------------- Quotes --------------------------------- */

export async function fetchQuote(trip: TripInput): Promise<QuoteResult> {
  const data = await request<{ quote: QuoteResult }>("/api/quote", {
    method: "POST",
    body: JSON.stringify({ trip }),
  });
  return data.quote;
}

/* --------------------------------- Bookings -------------------------------- */

export async function createBooking(input: BookingInput): Promise<{ booking: Booking; quote: QuoteResult; emailed: boolean }> {
  const data = await request<{ booking: Booking; quote: QuoteResult; emailed?: boolean; demo: boolean }>("/api/bookings", {
    method: "POST",
    body: JSON.stringify({ booking: input }),
  });
  if (data.demo) demoInsertBooking(data.booking);
  return { booking: data.booking, quote: data.quote, emailed: Boolean(data.emailed) };
}

export interface PaymentStart {
  demo: boolean;
  amount: number;
  clientSecret?: string;
  paymentIntentId?: string;
}

export async function startPayment(bookingRef: string, input: BookingInput): Promise<PaymentStart> {
  const data = await request<{ demo?: boolean; amount: number; clientSecret?: string; paymentIntentId?: string }>(
    "/api/stripe/payment-intent",
    { method: "POST", body: JSON.stringify({ bookingRef, booking: LIVE_DATA ? undefined : input }) },
  );
  return { demo: Boolean(data.demo), amount: data.amount, clientSecret: data.clientSecret, paymentIntentId: data.paymentIntentId };
}

export async function confirmPayment(bookingRef: string, paymentIntentId: string | null): Promise<boolean> {
  const data = await request<{ paid: boolean; amountPaid?: number | null }>("/api/stripe/confirm", {
    method: "POST",
    body: JSON.stringify({ bookingRef, paymentIntentId }),
  });
  if (data.paid && !LIVE_DATA) {
    const local = demoFindByRef(bookingRef);
    if (local && local.paymentStatus !== "paid") {
      demoUpdateBooking(local.id, {
        paymentStatus: "paid",
        status: "confirmed",
        isQuote: false,
        finalFare: data.amountPaid ?? local.estimatedFare,
        stripePaymentIntentId: paymentIntentId,
      });
    }
  }
  return data.paid;
}

export interface LookupResult {
  booking: BookingView;
  cancellation: CancellationDecision;
}

export async function lookupBooking(bookingRef: string, contact: string): Promise<LookupResult> {
  if (!LIVE_DATA) {
    const booking = demoFindByRef(bookingRef);
    if (!booking || !contactMatches(contact, booking.customerEmail, booking.customerPhone)) {
      throw new ApiError("We couldn't find a booking with that reference and contact detail.", 404);
    }
    return { booking, cancellation: evaluateCancellation(booking) };
  }
  return request<LookupResult>("/api/bookings/lookup", {
    method: "POST",
    body: JSON.stringify({ bookingRef, contact }),
  });
}

export async function cancelBooking(bookingRef: string, contact: string): Promise<{ refundAmount: number; message: string }> {
  if (!LIVE_DATA) {
    const booking = demoFindByRef(bookingRef);
    if (!booking || !contactMatches(contact, booking.customerEmail, booking.customerPhone)) {
      throw new ApiError("Booking not found.", 404);
    }
    const decision = evaluateCancellation(booking);
    if (!decision.allowed) throw new ApiError(decision.reason, 409);
    const refundAmount = decision.refundable ? decision.refundAmount : 0;
    demoUpdateBooking(booking.id, {
      status: "cancelled",
      cancelledAt: new Date().toISOString(),
      refundAmount,
      paymentStatus: refundAmount > 0 ? "refunded" : booking.paymentStatus,
    });
    return { refundAmount, message: decision.reason };
  }
  return request<{ refundAmount: number; message: string }>(`/api/bookings/${encodeURIComponent(bookingRef)}/cancel`, {
    method: "POST",
    body: JSON.stringify({ contact }),
  });
}

export async function fetchFlightStatus(
  flight: string,
  scheduled: string | null,
): Promise<{ flight: FlightStatusResult; adjustment: { shouldUpdate: boolean; adjustedPickupAt: string | null; flightStatus: string } | null }> {
  const params = new URLSearchParams({ flight });
  if (scheduled) params.set("scheduled", scheduled);
  return request(`/api/flights?${params.toString()}`);
}

/** Demo Mode: apply a flight check to the local booking (the cron does this in live mode). */
export function applyDemoFlightUpdate(bookingId: string, flightStatus: string, adjustedPickupAt: string | null) {
  if (LIVE_DATA) return;
  demoUpdateBooking(bookingId, { flightStatus, ...(adjustedPickupAt ? { adjustedPickupAt } : {}) });
}

/* ----------------------------------- Auth ---------------------------------- */

export interface SessionInfo {
  id: string;
  role: AccountRole;
  fullName: string;
  /** False for a driver who is still waiting for approval. */
  approved: boolean;
}

export async function getSession(): Promise<SessionInfo | null> {
  return (await request<{ session: SessionInfo | null }>("/api/auth")).session;
}

export async function login(email: string, password: string): Promise<SessionInfo> {
  return (await request<{ session: SessionInfo }>("/api/auth", { method: "POST", body: JSON.stringify({ email, password }) })).session;
}

export async function signup(input: {
  role: "driver" | "staff";
  fullName: string;
  email: string;
  phone: string;
  licenseNumber: string;
  password: string;
}): Promise<void> {
  await request("/api/auth/signup", { method: "POST", body: JSON.stringify(input) });
}

export async function resetPassword(token: string, password: string): Promise<void> {
  await request("/api/auth/reset", { method: "POST", body: JSON.stringify({ token, password }) });
}

export async function logout(): Promise<void> {
  await request("/api/auth", { method: "DELETE" });
}

/* ----------------------------- Driver documents ----------------------------- */

const APPLICATION = "/api/driver/application";

export const myDocumentUrl = (kind: DocumentKind) => `${APPLICATION}/documents/${kind}`;
export const driverDocumentUrl = (accountId: string, kind: DocumentKind) => `/api/admin/accounts/${accountId}/documents/${kind}`;

export async function fetchApplication(): Promise<DriverApplication> {
  return (await request<{ application: DriverApplication }>(APPLICATION)).application;
}

export async function uploadDocument(kind: DocumentKind, base64: string): Promise<DriverApplication> {
  const init = { method: "PUT", headers: { "Content-Type": "text/plain" }, body: base64 };
  return (await request<{ application: DriverApplication }>(myDocumentUrl(kind), init)).application;
}

export async function submitDriverApplication(details: Record<keyof DriverDetails, string>): Promise<DriverApplication> {
  return (await request<{ application: DriverApplication }>(APPLICATION, { method: "POST", body: JSON.stringify(details) })).application;
}

/* --------------------------------- Dispatch -------------------------------- */

export interface AdminData {
  bookings: BookingView[];
  drivers: Driver[];
  vehicles: FleetVehicle[];
  vehicleClasses: VehicleClass[];
  flatRates: FlatRate[];
}

export const fetchAdminData = () => request<AdminData>("/api/admin/data");

export interface AdminBookingPatch {
  status?: BookingStatus;
  driverId?: string | null;
  vehicleId?: string | null;
  finalFare?: number | null;
  notes?: string | null;
}

export async function adminUpdateBooking(id: string, patch: AdminBookingPatch): Promise<BookingView> {
  return (await request<{ booking: BookingView }>(`/api/admin/bookings/${id}`, { method: "PATCH", body: JSON.stringify(patch) })).booking;
}

export async function adminAddVehicle(input: { vehicleSlug: string; makeModel: string; plateNumber: string; year: number; driverId: string | null }): Promise<void> {
  await request("/api/admin/vehicles", { method: "POST", body: JSON.stringify(input) });
}

export async function adminSaveFlatRate(rate: { airportCode: string; cityZone: string; vehicleSlug: string; oneWayFare: number }): Promise<void> {
  await request("/api/admin/flat-rates", { method: "PUT", body: JSON.stringify(rate) });
}

/* ---------------------------- Accounts (owner only) ------------------------- */

export type AccountAction = "approve" | "changes" | "decline" | "disable" | "reset";

export async function fetchAccounts(): Promise<{ accounts: Account[]; applications: Record<string, DriverApplication> }> {
  return request("/api/admin/accounts");
}

export async function updateAccount(id: string, action: AccountAction, extra: { submittedAt?: string | null; note?: string } = {}): Promise<{ link?: string }> {
  return request(`/api/admin/accounts/${id}`, { method: "POST", body: JSON.stringify({ action, ...extra }) });
}

/* ---------------------------------- Driver --------------------------------- */

export async function fetchDriverRides(): Promise<DriverRide[]> {
  return (await request<{ rides: DriverRide[] }>("/api/driver/rides")).rides;
}

export async function fetchDriverRide(id: string): Promise<DriverRide> {
  return (await request<{ ride: DriverRide }>(`/api/driver/rides/${encodeURIComponent(id)}`)).ride;
}

export async function driverUpdateRide(id: string, status: BookingStatus): Promise<DriverRide> {
  return (await request<{ ride: DriverRide }>(`/api/driver/rides/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify({ status }) })).ride;
}
