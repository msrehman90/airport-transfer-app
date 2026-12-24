import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { BRAND, SERVICE_TYPE_LABELS, getVehicleSeed } from "../config";
import type { DriverDetails } from "../driver-application";
import { serverEnv } from "../env";
import { formatDateLong } from "../format";
import { formatUSD } from "../pricing";
import type { AccountRole, Booking } from "../types";
import { escapeHtml } from "./email";

interface EmailBinding {
  send(message: {
    from: { email: string; name: string };
    to: string;
    subject: string;
    text: string;
    html: string;
    replyTo?: string;
  }): Promise<unknown>;
}

interface Alert {
  subject: string;
  rows: [string, string | number | null | undefined][];
  link?: { label: string; path: string };
  replyTo?: string;
}

/**
 * Emails the business through Cloudflare Email (the EMAIL binding).
 * DISPATCH_EMAIL must be a verified destination address in the Cloudflare account.
 * A failed alert is logged and never breaks the booking or sign-up behind it.
 */
export async function sendAlert({ subject, rows, link, replyTo }: Alert): Promise<boolean> {
  const cleanSubject = subject.replace(/\s+/g, " ").slice(0, 200);
  const shown = rows.filter((r): r is [string, string | number] => r[1] != null && r[1] !== "");
  const url = link ? `${serverEnv.siteUrl()}${link.path}` : null;
  const text = [cleanSubject, "", ...shown.map(([k, v]) => `${k}: ${v}`), ...(url ? ["", `${link?.label}: ${url}`] : [])].join("\n");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#0b1f3a;max-width:600px">
<h1 style="font-size:20px">${escapeHtml(cleanSubject)}</h1>
<table cellpadding="6" style="font-size:15px;border-collapse:collapse">${shown
    .map(([k, v]) => `<tr><td style="color:#6b778c;vertical-align:top">${escapeHtml(k)}</td><td>${escapeHtml(String(v))}</td></tr>`)
    .join("")}</table>
${url ? `<p><a href="${escapeHtml(url)}" style="display:inline-block;background:#0b1f3a;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:999px;font-weight:bold">${escapeHtml(link!.label)}</a></p>` : ""}
</div>`;

  try {
    const { env } = getCloudflareContext();
    const binding = (env as unknown as { EMAIL?: EmailBinding }).EMAIL;
    const to = serverEnv.dispatchEmail();
    if (!binding || !to) {
      console.warn(`[alert] Not sent, ${binding ? "DISPATCH_EMAIL" : "the EMAIL binding"} is missing: ${cleanSubject}`);
      return false;
    }
    await binding.send({ from: { email: `alerts@${new URL(serverEnv.siteUrl()).hostname}`, name: `${BRAND.name} alerts` }, to, subject: cleanSubject, text, html, replyTo });
    return true;
  } catch (err) {
    console.error("[alert] Send failed:", cleanSubject, err);
    return false;
  }
}

/** Sends after the response, so nobody waits for an email. */
function inBackground(work: Promise<unknown>): void {
  try {
    getCloudflareContext().ctx.waitUntil(work);
  } catch {
    // No Cloudflare runtime (next dev): the promise handles its own errors.
  }
}

function bookingRows(b: Booking): Alert["rows"] {
  return [
    ["Pickup time", formatDateLong(b.adjustedPickupAt ?? b.scheduledPickupAt)],
    ["Pickup", b.pickupAddress],
    ["Drop-off", b.dropoffAddress],
    ["Hours", b.hoursBooked],
    ["Return", b.returnPickupAt ? formatDateLong(b.returnPickupAt) : null],
    ["Flight", b.flightNumber],
    ["Return flight", b.returnFlightNumber],
    ["Vehicle", getVehicleSeed(b.vehicleSlug)?.name ?? b.vehicleSlug],
    ["Passengers and bags", `${b.passengers} and ${b.luggage}`],
    ["Meet & Greet", b.meetAndGreet ? "Yes" : null],
    ["Child seats", b.childSeats || null],
    ["Customer", b.customerName],
    ["Phone", b.customerPhone],
    ["Email", b.customerEmail],
    ["Notes", b.notes],
    ["Fare", `${formatUSD(b.finalFare ?? b.estimatedFare)} (${b.paymentStatus})`],
    ["Reference", b.bookingRef],
  ];
}

const DISPATCH = { label: "Open dispatch", path: "/admin" };

export function alertNewBooking(b: Booking): void {
  inBackground(
    sendAlert({
      subject: `New booking: ${b.customerName}, ${formatDateLong(b.scheduledPickupAt)}`,
      rows: [["Service", SERVICE_TYPE_LABELS[b.serviceType]], ...bookingRows(b)],
      link: DISPATCH,
      replyTo: b.customerEmail,
    }),
  );
}

export function alertCancelled(b: Booking, refundAmount: number): void {
  inBackground(
    sendAlert({
      subject: `Cancelled: ${b.customerName}, ${formatDateLong(b.scheduledPickupAt)}`,
      rows: [["Refund", refundAmount > 0 ? formatUSD(refundAmount) : null], ...bookingRows(b)],
      link: DISPATCH,
    }),
  );
}

export function alertFlightChange(b: Booking, flightStatus: string, newPickupIso: string): Promise<boolean> {
  return sendAlert({
    subject: `Flight ${b.flightNumber} ${flightStatus}: ${b.bookingRef} pickup now ${formatDateLong(newPickupIso)}`,
    rows: [["Original pickup", formatDateLong(b.scheduledPickupAt)], ...bookingRows({ ...b, adjustedPickupAt: newPickupIso })],
    link: DISPATCH,
  });
}

/** Says the documents are ready. The files and policy details stay on the site, out of email. */
export function alertDriverDocuments(a: { fullName: string; phone: string; email: string; status: string }, d: DriverDetails): void {
  const approved = a.status === "approved";
  inBackground(
    sendAlert({
      subject: `${approved ? "Updated driver documents" : "Driver ready to check"}: ${a.fullName}`,
      rows: [
        ["Name", a.fullName],
        ["Phone", a.phone],
        ["Email", a.email],
        ["Car", `${d.carYear} ${d.carMakeModel}, ${d.carColor}`],
        ["Seats, including driver", d.seats],
        ["Next step", approved ? "Check the new documents under Team." : "Check the documents under Team, then approve, send back or decline."],
      ],
      link: { label: "Check the documents", path: "/admin" },
    }),
  );
}

export function alertAccountRequest(a: { role: Exclude<AccountRole, "owner">; fullName: string; phone: string; email: string; licenseNumber: string | null }): void {
  const kind = a.role === "driver" ? "driver" : "staff";
  inBackground(
    sendAlert({
      subject: `New ${kind} request: ${a.fullName}`,
      rows: [
        ["Name", a.fullName],
        ["Phone", a.phone],
        ["Email", a.email],
        ["License number", a.licenseNumber],
        ["Asking for", kind === "driver" ? "Driver account" : "Staff account (can see every booking and customer)"],
        ["Next step", kind === "driver" ? "Nothing yet. You'll get another email when they've sent their license, insurance, registration and car photos." : "Check that you know this person, then approve or decline under Team. They can't sign in until you do."],
      ],
      link: { label: "Review the request", path: "/admin" },
    }),
  );
}
