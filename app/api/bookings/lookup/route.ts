import { NextResponse } from "next/server";
import { withinLimit } from "@/lib/server/accounts";
import { clientIp } from "@/lib/server/auth";
import { evaluateCancellation } from "@/lib/policy";
import { publicBooking } from "@/lib/server/bookings";
import { databaseReady } from "@/lib/server/db";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";
import { getBookingByRef } from "@/lib/server/repo";
import { contactMatches, lookupSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** POST /api/bookings/lookup — find a booking by reference + email or phone. */
export async function POST(request: Request) {
  if (!databaseReady()) {
    return jsonError("Booking lookup runs in the browser in Demo Mode.", 409, { demo: true });
  }
  const body = await readJson(request);
  if (!body) return jsonError("Invalid JSON body");
  try {
    const { bookingRef, contact } = lookupSchema.parse(body);
    if (!(await withinLimit(`lookup:${clientIp(request)}`, 60, 15))) return jsonError("Too many searches. Try again in 15 minutes.", 429);
    const booking = await getBookingByRef(bookingRef);
    if (!booking || !contactMatches(contact, booking.customerEmail, booking.customerPhone)) {
      return jsonError("We couldn't find a booking with that reference and contact detail.", 404);
    }
    return NextResponse.json({
      booking: publicBooking(booking),
      cancellation: evaluateCancellation(booking),
    });
  } catch (err) {
    return handleRouteError(err);
  }
}
