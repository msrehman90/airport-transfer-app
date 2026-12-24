import "server-only";
import { bookingPatchToRow, bookingToRow, rowToBookingView, rowToVehicle, seedFlatRates, seedVehicleClasses } from "../mappers";
import type { Booking, BookingView, Driver, FlatRate, FleetVehicle, VehicleClass } from "../types";
import { getDb, requireDb, type Row } from "./db";

/* ---------------------------------- Catalog --------------------------------- */

export async function getVehicleClasses(): Promise<VehicleClass[]> {
  return seedVehicleClasses();
}

/** Default fares from lib/config.ts with any changes saved by dispatch. */
export async function getFlatRates(): Promise<FlatRate[]> {
  const db = getDb();
  if (!db) return seedFlatRates();
  const { results } = await db.prepare("SELECT * FROM flat_rate_overrides").all();
  const changed = new Map(results.map((r) => [`${r.airport_code}|${r.city_zone}|${r.vehicle_slug}`, Number(r.one_way_fare)]));
  return seedFlatRates().map((r) => ({ ...r, oneWayFare: changed.get(`${r.airportCode}|${r.cityZone}|${r.vehicleSlug}`) ?? r.oneWayFare }));
}

export async function findFlatRate(airportCode: string, cityZone: string, classId: string): Promise<number | null> {
  const rates = await getFlatRates();
  return rates.find((r) => r.airportCode === airportCode && r.cityZone === cityZone && r.vehicleClassId === classId)?.oneWayFare ?? null;
}

export async function saveFlatRate(input: { airportCode: string; cityZone: string; vehicleSlug: string; oneWayFare: number }): Promise<void> {
  await requireDb()
    .prepare(
      `INSERT INTO flat_rate_overrides (airport_code, city_zone, vehicle_slug, one_way_fare) VALUES (?, ?, ?, ?)
       ON CONFLICT (airport_code, city_zone, vehicle_slug) DO UPDATE SET one_way_fare = excluded.one_way_fare`,
    )
    .bind(input.airportCode, input.cityZone, input.vehicleSlug, input.oneWayFare)
    .run();
}

/* --------------------------------- Bookings --------------------------------- */

const BOOKING_VIEW = `
  SELECT b.*, d.full_name AS driver_name, d.phone AS driver_phone, v.make_model AS vehicle_make_model, v.plate_number AS vehicle_plate
  FROM bookings b
  LEFT JOIN accounts d ON d.id = b.driver_id
  LEFT JOIN vehicles v ON v.id = b.vehicle_id`;

async function findBooking(where: string, ...values: string[]): Promise<BookingView | null> {
  const row = await requireDb().prepare(`${BOOKING_VIEW} WHERE ${where}`).bind(...values).first();
  return row ? rowToBookingView(row) : null;
}

export async function insertBooking(booking: Booking): Promise<BookingView> {
  const row = bookingToRow(booking);
  const columns = Object.keys(row);
  await requireDb()
    .prepare(`INSERT INTO bookings (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`)
    .bind(...Object.values(row))
    .run();
  const saved = await getBookingById(booking.id);
  if (!saved) throw new Error("Booking was not saved");
  return saved;
}

export const getBookingByRef = (ref: string) => findBooking("b.booking_ref = ?", ref.toUpperCase());
export const getBookingById = (id: string) => findBooking("b.id = ?", id);
export const getBookingByPaymentIntent = (id: string) => findBooking("b.stripe_payment_intent_id = ?", id);

async function patchBooking(id: string, row: Row): Promise<void> {
  const columns = Object.keys(row);
  if (columns.length === 0) return;
  await requireDb()
    .prepare(`UPDATE bookings SET ${columns.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`)
    .bind(...Object.values(row), id)
    .run();
}

export async function updateBooking(id: string, patch: Partial<Booking>): Promise<BookingView> {
  await patchBooking(id, bookingPatchToRow(patch));
  const updated = await getBookingById(id);
  if (!updated) throw new Error("Booking not found");
  return updated;
}

export async function listBookings(): Promise<BookingView[]> {
  // Newest first so the limit never hides upcoming rides; the dashboard sorts them.
  const { results } = await requireDb().prepare(`${BOOKING_VIEW} ORDER BY b.scheduled_pickup_at DESC LIMIT 1000`).all();
  return results.map(rowToBookingView);
}

/** Inbound airport pickups in the next few hours whose flights should be checked. */
export async function listUpcomingFlightPickups(lookaheadHours: number): Promise<BookingView[]> {
  const now = Date.now();
  const { results } = await requireDb()
    .prepare(
      `${BOOKING_VIEW} WHERE b.service_type = 'from_airport' AND b.flight_number IS NOT NULL AND b.is_quote = 0
       AND b.status IN ('confirmed', 'pending', 'assigned') AND b.scheduled_pickup_at BETWEEN ? AND ?`,
    )
    .bind(new Date(now).toISOString(), new Date(now + lookaheadHours * 3_600_000).toISOString())
    .all();
  return results.map(rowToBookingView);
}

export async function markFlightChecked(id: string, patch: Partial<Booking>): Promise<void> {
  await patchBooking(id, { ...bookingPatchToRow(patch), flight_checked_at: new Date().toISOString() });
}

/* ----------------------------------- Rides ---------------------------------- */
/* Every query here filters on driver_id, so a driver can only reach their own.  */

export async function listDriverRides(driverId: string): Promise<BookingView[]> {
  const { results } = await requireDb()
    .prepare(
      `SELECT * FROM (${BOOKING_VIEW} WHERE b.driver_id = ? AND b.status <> 'cancelled' ORDER BY b.scheduled_pickup_at DESC LIMIT 200)
       ORDER BY scheduled_pickup_at`,
    )
    .bind(driverId)
    .all();
  return results.map(rowToBookingView);
}

export const getDriverRide = (id: string, driverId: string) => findBooking("b.id = ? AND b.driver_id = ?", id, driverId);

/** Returns false when the ride isn't this driver's or is already closed. */
export async function setDriverRideStatus(id: string, driverId: string, status: string): Promise<boolean> {
  const { meta } = await requireDb()
    .prepare("UPDATE bookings SET status = ? WHERE id = ? AND driver_id = ? AND status NOT IN ('cancelled', 'completed')")
    .bind(status, id, driverId)
    .run();
  return meta.changes > 0;
}

/* ------------------------------ Drivers & fleet ------------------------------ */

function rowToDriver(r: Row): Driver {
  return {
    id: String(r.id),
    fullName: String(r.full_name),
    phone: String(r.phone),
    email: String(r.email),
    licenseNumber: r.license_number as string | null,
    status: String(r.status),
  };
}

/** Approved drivers only: nobody else can be given a ride. */
export async function listDrivers(): Promise<Driver[]> {
  const { results } = await requireDb()
    .prepare("SELECT * FROM accounts WHERE role = 'driver' AND status = 'approved' ORDER BY full_name")
    .all();
  return results.map(rowToDriver);
}

export async function getDriver(id: string): Promise<Driver | null> {
  const row = await requireDb().prepare("SELECT * FROM accounts WHERE id = ? AND role = 'driver' AND status = 'approved'").bind(id).first();
  return row ? rowToDriver(row) : null;
}

export async function listFleetVehicles(): Promise<FleetVehicle[]> {
  const { results } = await requireDb().prepare("SELECT * FROM vehicles ORDER BY plate_number").all();
  return results.map(rowToVehicle);
}

export async function createVehicle(input: { vehicleSlug: string; makeModel: string; plateNumber: string; year: number; driverId: string | null }): Promise<boolean> {
  const { meta } = await requireDb()
    .prepare("INSERT INTO vehicles (id, vehicle_slug, make_model, plate_number, year, driver_id) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (plate_number) DO NOTHING")
    .bind(crypto.randomUUID(), input.vehicleSlug, input.makeModel, input.plateNumber, input.year, input.driverId)
    .run();
  return meta.changes > 0;
}

