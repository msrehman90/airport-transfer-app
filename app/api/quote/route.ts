import { NextResponse } from "next/server";
import { z } from "zod";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";
import { resolveQuote } from "@/lib/server/quote";
import { tripSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ trip: tripSchema });

/** POST /api/quote — validates a trip and returns a server-computed, itemised fare. */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (!body) return jsonError("Invalid JSON body");
  try {
    const { trip } = bodySchema.parse(body);
    return NextResponse.json({ quote: await resolveQuote(trip) });
  } catch (err) {
    return handleRouteError(err);
  }
}
