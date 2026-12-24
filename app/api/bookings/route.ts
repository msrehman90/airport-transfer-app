import { NextResponse } from "next/server";
import { z } from "zod";
import { serverEnv } from "@/lib/env";
import { withinLimit } from "@/lib/server/accounts";
import { alertNewBooking } from "@/lib/server/alerts";
import { clientIp } from "@/lib/server/auth";
import { buildBooking, publicBooking } from "@/lib/server/bookings";
import { sendQuoteEmail } from "@/lib/server/email";
import { databaseReady } from "@/lib/server/db";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";
import { resolveQuote } from "@/lib/server/quote";
import { insertBooking } from "@/lib/server/repo";
import { bookingSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ booking: bookingSchema });

/**
 * POST /api/bookings — creates a pending booking (or saved quote) with a
 * server-computed fare and unique booking_ref.
 *
 * Demo (no database): the booking is built and priced here but returned to
 * the browser to be stored in LocalStorage.
 */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return jsonError("Invalid JSON body");
  try {
    const { booking: input } = bodySchema.parse(body);
    if (databaseReady() && !(await withinLimit(`book:${clientIp(request)}`, 15, 60))) {
      return jsonError("Too many bookings from this connection. Please call us instead.", 429);
    }
    const quote = await resolveQuote(input.trip, { requireAddresses: true });
    const draft = buildBooking(input, quote);

    if (!databaseReady()) {
      if (input.mode === "quote") await sendQuoteEmail(draft, quote.lineItems);
      return NextResponse.json({ booking: draft, quote, demo: true }, { status: 201 });
    }

    const saved = await insertBooking(draft);
    let emailed = false;
    if (input.mode === "quote") {
      emailed = (await sendQuoteEmail(saved, quote.lineItems)).sent;
    } else if (!serverEnv.stripeReady()) {
      // With card payments on, the alert goes out once the booking is paid.
      alertNewBooking(saved);
    }
    return NextResponse.json({ booking: publicBooking(saved), quote, emailed, demo: false }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
