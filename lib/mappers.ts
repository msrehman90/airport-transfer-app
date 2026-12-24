import { DEFAULT_FLAT_RATES, VEHICLE_CLASSES } from "./config";
import type { Booking, BookingView, FlatRate, FleetVehicle, VehicleClass } from "./types";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;

const num = (v: unknown): number => (v == null ? 0 : Number(v));
const numOrNull = (v: unknown): number | null => (v == null ? null : Number(v));

export function vehicleClassId(slug: string): string {
  return `vc-${slug}`;
}

/** Vehicle classes built from lib/config.ts. */
export function seedVehicleClasses(): VehicleClass[] {
  return VEHICLE_CLASSES.map((v) => ({
    id: vehicleClassId(v.slug),
    slug: v.slug,
    name: v.name,
    description: v.description,
    exampleModels: v.exampleModels,
    maxPassengers: v.maxPassengers,
    maxLuggage: v.maxLuggage,
    hourlyRate: v.hourlyRate,
    minHours: v.minHours,
    baseFare: v.baseFare,
    perMileRate: v.perMileRate,
  }));
}

/** Default flat rates built from lib/config.ts. */
export function seedFlatRates(): FlatRate[] {
  return DEFAULT_FLAT_RATES.map((r) => ({
    id: `fr-${r.airportCode}-${r.cityZone}-${r.vehicleSlug}`,
    airportCode: r.airportCode,
    cityZone: r.cityZone,
    vehicleClassId: vehicleClassId(r.vehicleSlug),
    vehicleSlug: r.vehicleSlug,
    oneWayFare: r.oneWayFare,
  }));
}

export function rowToVehicle(r: Row): FleetVehicle {
  return {
    id: r.id,
    vehicleClassId: vehicleClassId(r.vehicle_slug),
    vehicleSlug: r.vehicle_slug,
    makeModel: r.make_model,
    plateNumber: r.plate_number,
    year: num(r.year),
    driverId: r.driver_id ?? null,
    status: r.status ?? "active",
  };
}

export function rowToBooking(r: Row): Booking {
  return {
    id: r.id,
    bookingRef: r.booking_ref,
    serviceType: r.service_type,
    tripType: r.trip_type,
    vehicleClassId: vehicleClassId(r.vehicle_slug),
    vehicleSlug: r.vehicle_slug,
    customerName: r.customer_name,
    customerEmail: r.customer_email,
    customerPhone: r.customer_phone,
    pickupAddress: r.pickup_address,
    dropoffAddress: r.dropoff_address ?? null,
    airportCode: r.airport_code ?? null,
    cityZone: r.city_zone ?? null,
    hoursBooked: numOrNull(r.hours_booked),
    passengers: num(r.passengers),
    luggage: num(r.luggage),
    scheduledPickupAt: r.scheduled_pickup_at,
    adjustedPickupAt: r.adjusted_pickup_at ?? null,
    flightNumber: r.flight_number ?? null,
    flightStatus: r.flight_status ?? null,
    returnPickupAt: r.return_pickup_at ?? null,
    returnFlightNumber: r.return_flight_number ?? null,
    meetAndGreet: Boolean(r.meet_and_greet),
    childSeats: num(r.child_seats),
    notes: r.notes ?? null,
    estimatedFare: num(r.estimated_fare),
    finalFare: numOrNull(r.final_fare),
    distanceMiles: numOrNull(r.distance_miles),
    pricingMethod: r.pricing_method ?? null,
    isQuote: Boolean(r.is_quote),
    stripePaymentIntentId: r.stripe_payment_intent_id ?? null,
    paymentStatus: r.payment_status ?? "unpaid",
    status: r.status ?? "pending",
    driverId: r.driver_id ?? null,
    vehicleId: r.vehicle_id ?? null,
    refundAmount: numOrNull(r.refund_amount),
    cancelledAt: r.cancelled_at ?? null,
    createdAt: r.created_at ?? new Date().toISOString(),
  };
}

export function rowToBookingView(r: Row): BookingView {
  const b = rowToBooking(r);
  return {
    ...b,
    driver: r.driver_name ? { id: r.driver_id, fullName: r.driver_name, phone: r.driver_phone } : null,
    vehicle: r.vehicle_plate ? { id: r.vehicle_id, makeModel: r.vehicle_make_model, plateNumber: r.vehicle_plate } : null,
  };
}

/** Booking (app model) → database row for insert. */
export function bookingToRow(b: Booking): Row {
  return {
    id: b.id,
    booking_ref: b.bookingRef,
    service_type: b.serviceType,
    trip_type: b.tripType,
    vehicle_slug: b.vehicleSlug,
    customer_name: b.customerName,
    customer_email: b.customerEmail,
    customer_phone: b.customerPhone,
    pickup_address: b.pickupAddress,
    dropoff_address: b.dropoffAddress,
    airport_code: b.airportCode,
    city_zone: b.cityZone,
    hours_booked: b.hoursBooked,
    passengers: b.passengers,
    luggage: b.luggage,
    scheduled_pickup_at: b.scheduledPickupAt,
    adjusted_pickup_at: b.adjustedPickupAt,
    flight_number: b.flightNumber,
    flight_status: b.flightStatus,
    return_pickup_at: b.returnPickupAt,
    return_flight_number: b.returnFlightNumber,
    meet_and_greet: b.meetAndGreet ? 1 : 0,
    child_seats: b.childSeats,
    notes: b.notes,
    estimated_fare: b.estimatedFare,
    final_fare: b.finalFare,
    distance_miles: b.distanceMiles,
    pricing_method: b.pricingMethod,
    is_quote: b.isQuote ? 1 : 0,
    payment_status: b.paymentStatus,
    status: b.status,
    created_at: b.createdAt,
  };
}

/** Partial camelCase booking patch → snake_case update. */
export function bookingPatchToRow(patch: Partial<Booking>): Row {
  const map: Record<string, string> = {
    status: "status",
    paymentStatus: "payment_status",
    driverId: "driver_id",
    vehicleId: "vehicle_id",
    finalFare: "final_fare",
    estimatedFare: "estimated_fare",
    adjustedPickupAt: "adjusted_pickup_at",
    flightStatus: "flight_status",
    stripePaymentIntentId: "stripe_payment_intent_id",
    refundAmount: "refund_amount",
    cancelledAt: "cancelled_at",
    notes: "notes",
    isQuote: "is_quote",
  };
  const row: Row = {};
  for (const [k, v] of Object.entries(patch)) {
    const col = map[k];
    if (col && v !== undefined) row[col] = typeof v === "boolean" ? Number(v) : v;
  }
  return row;
}
