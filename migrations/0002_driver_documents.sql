-- Driver applications: what the owner checks before approving a driver.

CREATE TABLE driver_applications (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  license_expires TEXT,
  insurer TEXT,
  policy_number TEXT,
  insurance_expires TEXT,
  car_make_model TEXT,
  car_year INTEGER,
  car_color TEXT,
  plate_number TEXT,
  seats INTEGER,
  registration_expires TEXT,
  -- Cleared whenever anything changes, so the owner never approves files they haven't seen.
  submitted_at TEXT,
  review_note TEXT
);

-- One file of each kind per driver. The file is base64 text, under D1's 2 MB row limit.
CREATE TABLE driver_documents (
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('license_front', 'license_back', 'insurance', 'registration', 'car_front', 'car_rear', 'car_interior')),
  content_type TEXT NOT NULL CHECK (content_type IN ('image/jpeg', 'application/pdf')),
  size INTEGER NOT NULL,
  data TEXT NOT NULL,
  uploaded_at TEXT NOT NULL,
  PRIMARY KEY (account_id, kind)
);
