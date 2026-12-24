import { NextResponse } from "next/server";
import { z } from "zod";
import { VEHICLE_CLASSES } from "@/lib/config";
import { requireDispatch, sameOrigin } from "@/lib/server/auth";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";
import { createVehicle, getDriver } from "@/lib/server/repo";

export const dynamic = "force-dynamic";

const vehicleSchema = z.object({
  vehicleSlug: z.enum(VEHICLE_CLASSES.map((v) => v.slug) as [string, ...string[]]),
  makeModel: z.string().trim().min(2, "Enter the make and model").max(80),
  plateNumber: z.string().trim().toUpperCase().min(2, "Enter the plate").max(12),
  year: z.number().int().min(1990, "Enter a valid year").max(2100, "Enter a valid year"),
  driverId: z.string().uuid().nullable(),
});

/** POST /api/admin/vehicles — add a car to the fleet. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return jsonError("Request blocked.", 403);
  try {
    if (!(await requireDispatch())) return jsonError("Unauthorized", 401);
    const input = vehicleSchema.parse(await readJson(request));
    if (input.driverId && !(await getDriver(input.driverId))) return jsonError("Choose an approved driver.", 409);
    if (!(await createVehicle(input))) return jsonError("That plate is already in the fleet.", 409);
    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    return handleRouteError(err);
  }
}
