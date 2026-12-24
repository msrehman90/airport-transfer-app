-- RideZuzu database (Cloudflare D1 / SQLite)

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  license_number TEXT,
  role TEXT NOT NULL CHECK (role IN ('driver', 'staff', 'owner')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'disabled')),
  approved_by TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  approved_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_accounts_role_status ON accounts (role, status);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_account ON sessions (account_id);

CREATE TABLE password_resets (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

CREATE TABLE rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  resets_at INTEGER NOT NULL
);

CREATE TABLE vehicles (
  id TEXT PRIMARY KEY,
  vehicle_slug TEXT NOT NULL,
  make_model TEXT NOT NULL,
  plate_number TEXT NOT NULL UNIQUE COLLATE NOCASE,
  year INTEGER NOT NULL,
  driver_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'active'
);

-- Fares changed by dispatch. Anything not listed here uses the default in lib/config.ts.
CREATE TABLE flat_rate_overrides (
  airport_code TEXT NOT NULL,
  city_zone TEXT NOT NULL,
  vehicle_slug TEXT NOT NULL,
  one_way_fare REAL NOT NULL CHECK (one_way_fare > 0),
  PRIMARY KEY (airport_code, city_zone, vehicle_slug)
);

CREATE TABLE bookings (
  id TEXT PRIMARY KEY,
  booking_ref TEXT NOT NULL UNIQUE,
  service_type TEXT NOT NULL CHECK (service_type IN ('to_airport', 'from_airport', 'hourly', 'point_to_point')),
  trip_type TEXT NOT NULL CHECK (trip_type IN ('one_way', 'round_trip')),
  vehicle_slug TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  pickup_address TEXT NOT NULL,
  dropoff_address TEXT,
  airport_code TEXT,
  city_zone TEXT,
  hours_booked INTEGER,
  passengers INTEGER NOT NULL,
  luggage INTEGER NOT NULL,
  scheduled_pickup_at TEXT NOT NULL,
  adjusted_pickup_at TEXT,
  flight_number TEXT,
  flight_status TEXT,
  flight_checked_at TEXT,
  return_pickup_at TEXT,
  return_flight_number TEXT,
  meet_and_greet INTEGER NOT NULL DEFAULT 0,
  child_seats INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  estimated_fare REAL NOT NULL,
  final_fare REAL,
  distance_miles REAL,
  pricing_method TEXT,
  is_quote INTEGER NOT NULL DEFAULT 0,
  stripe_payment_intent_id TEXT,
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  status TEXT NOT NULL DEFAULT 'pending',
  driver_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  vehicle_id TEXT REFERENCES vehicles(id) ON DELETE SET NULL,
  refund_amount REAL,
  cancelled_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_bookings_pickup ON bookings (scheduled_pickup_at);
CREATE INDEX idx_bookings_driver ON bookings (driver_id, scheduled_pickup_at);
CREATE INDEX idx_bookings_intent ON bookings (stripe_payment_intent_id);
