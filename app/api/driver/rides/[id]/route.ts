import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, sameOrigin } from "@/lib/server/auth";
import { driverRide } from "@/lib/server/bookings";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";
import { getDriverRide, setDriverRideStatus } from "@/lib/server/repo";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ status: z.enum(["en_route", "arrived", "in_progress", "completed"]) });
/** The same answer for another driver's ride and one that doesn't exist, so links reveal nothing. */
const NOT_FOUND = "This ride isn't assigned to you.";

type Context = { params: Promise<{ id: string }> };

/** GET /api/driver/rides/[id] — one ride, only if it's assigned to the signed-in driver. */
export async function GET(_request: Request, { params }: Context) {
  try {
    const driver = await requireRole("driver");
    if (!driver) return jsonError("Unauthorized", 401);
    const ride = await getDriverRide((await params).id, driver.id);
    return ride && ride.status !== "cancelled" ? NextResponse.json({ ride: driverRide(ride) }) : jsonError(NOT_FOUND, 404);
  } catch (err) {
    return handleRouteError(err);
  }
}

/** PATCH /api/driver/rides/[id] — move the driver's own ride through En Route → Arrived → On Board → Completed. */
export async function PATCH(request: Request, { params }: Context) {
  if (!sameOrigin(request)) return jsonError("Request blocked.", 403);
  try {
    const driver = await requireRole("driver");
    if (!driver) return jsonError("Unauthorized", 401);
    const { id } = await params;
    const { status } = bodySchema.parse(await readJson(request));
    const changed = await setDriverRideStatus(id, driver.id, status);
    const ride = await getDriverRide(id, driver.id);
    if (!ride) return jsonError(NOT_FOUND, 404);
    if (!changed) return jsonError("This ride is closed.", 409);
    return NextResponse.json({ ride: driverRide(ride) });
  } catch (err) {
    return handleRouteError(err);
  }
}
