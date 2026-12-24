import { NextResponse } from "next/server";
import { requireRole } from "@/lib/server/auth";
import { driverRide } from "@/lib/server/bookings";
import { handleRouteError, jsonError } from "@/lib/server/http";
import { listDriverRides } from "@/lib/server/repo";

export const dynamic = "force-dynamic";

/** GET /api/driver/rides — only the rides assigned to the signed-in driver. */
export async function GET() {
  try {
    const driver = await requireRole("driver");
    if (!driver) return jsonError("Unauthorized", 401);
    return NextResponse.json({ rides: (await listDriverRides(driver.id)).map(driverRide) });
  } catch (err) {
    return handleRouteError(err);
  }
}
