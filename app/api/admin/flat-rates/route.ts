import { NextResponse } from "next/server";
import { z } from "zod";
import { AIRPORTS, CITY_ZONES, VEHICLE_CLASSES } from "@/lib/config";
import { requireDispatch, sameOrigin } from "@/lib/server/auth";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";
import { saveFlatRate } from "@/lib/server/repo";

export const dynamic = "force-dynamic";

const rateSchema = z.object({
  airportCode: z.enum(AIRPORTS.map((a) => a.code) as [string, ...string[]]),
  cityZone: z.enum(CITY_ZONES.map((c) => c.slug) as [string, ...string[]]),
  vehicleSlug: z.enum(VEHICLE_CLASSES.map((v) => v.slug) as [string, ...string[]]),
  oneWayFare: z.number().positive().max(10_000),
});

/** PUT /api/admin/flat-rates — change one flat rate. */
export async function PUT(request: Request) {
  if (!sameOrigin(request)) return jsonError("Request blocked.", 403);
  try {
    if (!(await requireDispatch())) return jsonError("Unauthorized", 401);
    await saveFlatRate(rateSchema.parse(await readJson(request)));
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
