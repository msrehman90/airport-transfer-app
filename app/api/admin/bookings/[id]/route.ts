import { NextResponse } from "next/server";
import { z } from "zod";
import { BOOKING_STATUSES } from "@/lib/config";
import { requireDispatch, sameOrigin } from "@/lib/server/auth";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";
import { getBookingById, getDriver, updateBooking } from "@/lib/server/repo";

export const dynamic = "force-dynamic";

const patchSchema = z
  .object({
    status: z.enum(BOOKING_STATUSES).optional(),
    driverId: z.string().uuid().nullable().optional(),
    vehicleId: z.string().uuid().nullable().optional(),
    finalFare: z.number().min(0).max(100_000).nullable().optional(),
    notes: z.string().max(1000).nullable().optional(),
  })
  .strict();

/** PATCH /api/admin/bookings/[id] — assign driver/vehicle, change status, override final fare. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return jsonError("Request blocked.", 403);
  const { id } = await params;
  const body = await readJson(request);
  if (!body) return jsonError("Invalid JSON body");
  try {
    if (!(await requireDispatch())) return jsonError("Unauthorized", 401);
    const patch = patchSchema.parse(body);
    const existing = await getBookingById(id);
    if (!existing) return jsonError("Booking not found.", 404);
    if (existing.paymentStatus === "paid" && patch.finalFare != null && patch.finalFare !== existing.finalFare) {
      return jsonError("This booking is already paid; refund or charge the difference in Stripe.", 409);
    }
    if (patch.driverId && !(await getDriver(patch.driverId))) return jsonError("Choose an approved driver.", 409);
    const next = { ...patch };
    // Assigning a driver to a confirmed ride moves it to "assigned".
    if (patch.driverId && !patch.status && (existing.status === "confirmed" || existing.status === "pending")) {
      next.status = "assigned";
    }
    // Taking the driver off sends it back to the unassigned list.
    if (patch.driverId === null && !patch.status && existing.status === "assigned") next.status = "confirmed";
    const updated = await updateBooking(id, next);
    return NextResponse.json({ booking: updated });
  } catch (err) {
    return handleRouteError(err);
  }
}
