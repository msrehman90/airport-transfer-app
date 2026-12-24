import "server-only";
import { DOCUMENTS, type DocumentKind, type DriverApplication, type DriverDetails, type UploadedDocument } from "../driver-application";
import { requireDb, type Row } from "./db";

/** Leaves room for bookings inside the free 500 MB database. */
const STORAGE_LIMIT_BYTES = 280_000_000;

function rowToApplication(r: Row | null | undefined, documents: UploadedDocument[]): DriverApplication {
  return {
    details: r?.license_expires
      ? {
          licenseExpires: String(r.license_expires),
          insurer: String(r.insurer),
          policyNumber: String(r.policy_number),
          insuranceExpires: String(r.insurance_expires),
          carMakeModel: String(r.car_make_model),
          carYear: Number(r.car_year),
          carColor: String(r.car_color),
          plateNumber: String(r.plate_number),
          seats: Number(r.seats),
          registrationExpires: String(r.registration_expires),
        }
      : null,
    documents: documents.sort((a, b) => order(a.kind) - order(b.kind)),
    submittedAt: (r?.submitted_at as string | null) ?? null,
    reviewNote: (r?.review_note as string | null) ?? null,
  };
}

const order = (kind: DocumentKind) => DOCUMENTS.findIndex((d) => d.kind === kind);

const rowToDocument = (r: Row): UploadedDocument => ({
  kind: r.kind as DocumentKind,
  contentType: r.content_type as UploadedDocument["contentType"],
  uploadedAt: String(r.uploaded_at),
});

export async function getApplication(accountId: string): Promise<DriverApplication> {
  const db = requireDb();
  const [app, docs] = await db.batch([
    db.prepare("SELECT * FROM driver_applications WHERE account_id = ?").bind(accountId),
    db.prepare("SELECT kind, content_type, uploaded_at FROM driver_documents WHERE account_id = ?").bind(accountId),
  ]);
  return rowToApplication(app.results[0], docs.results.map(rowToDocument));
}

/** Every driver's application by account id, without the files. */
export async function listApplications(): Promise<Record<string, DriverApplication>> {
  const db = requireDb();
  const [apps, docs] = await db.batch([
    db.prepare("SELECT * FROM driver_applications"),
    db.prepare("SELECT account_id, kind, content_type, uploaded_at FROM driver_documents"),
  ]);
  const files = new Map<string, UploadedDocument[]>();
  for (const r of docs.results) files.set(String(r.account_id), [...(files.get(String(r.account_id)) ?? []), rowToDocument(r)]);
  const rows = new Map(apps.results.map((r) => [String(r.account_id), r]));
  return Object.fromEntries([...new Set([...rows.keys(), ...files.keys()])].map((id) => [id, rowToApplication(rows.get(id), files.get(id) ?? [])]));
}

/** The file type, read from the file itself rather than its name. Only photos (JPEG) and PDFs are accepted. */
export function documentType(base64: string): UploadedDocument["contentType"] | null {
  if (base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  if (base64.startsWith("/9j/")) return "image/jpeg";
  if (base64.startsWith("JVBERi0")) return "application/pdf";
  return null;
}

/** Saves or replaces one file. The driver has to submit again afterwards. Returns false when storage is full. */
export async function saveDocument(accountId: string, kind: DocumentKind, contentType: UploadedDocument["contentType"], base64: string): Promise<boolean> {
  const db = requireDb();
  const used = await db.prepare("SELECT COALESCE(SUM(size), 0) AS total FROM driver_documents").first();
  if (Number(used?.total ?? 0) + base64.length > STORAGE_LIMIT_BYTES) return false;
  await db.batch([
    db
      .prepare(
        `INSERT INTO driver_documents (account_id, kind, content_type, size, data, uploaded_at) VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT (account_id, kind) DO UPDATE SET
           content_type = excluded.content_type, size = excluded.size, data = excluded.data, uploaded_at = excluded.uploaded_at`,
      )
      .bind(accountId, kind, contentType, base64.length, base64, new Date().toISOString()),
    db.prepare("UPDATE driver_applications SET submitted_at = NULL WHERE account_id = ?").bind(accountId),
  ]);
  return true;
}

export async function readDocument(accountId: string, kind: DocumentKind): Promise<{ contentType: string; bytes: Buffer } | null> {
  const row = await requireDb().prepare("SELECT content_type, data FROM driver_documents WHERE account_id = ? AND kind = ?").bind(accountId, kind).first();
  return row ? { contentType: String(row.content_type), bytes: Buffer.from(String(row.data), "base64") } : null;
}

export async function submitApplication(accountId: string, d: DriverDetails): Promise<void> {
  await requireDb()
    .prepare(
      `INSERT INTO driver_applications (account_id, license_expires, insurer, policy_number, insurance_expires, car_make_model, car_year, car_color,
         plate_number, seats, registration_expires, submitted_at, review_note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
       ON CONFLICT (account_id) DO UPDATE SET
         license_expires = excluded.license_expires, insurer = excluded.insurer, policy_number = excluded.policy_number,
         insurance_expires = excluded.insurance_expires, car_make_model = excluded.car_make_model, car_year = excluded.car_year,
         car_color = excluded.car_color, plate_number = excluded.plate_number, seats = excluded.seats,
         registration_expires = excluded.registration_expires, submitted_at = excluded.submitted_at, review_note = NULL`,
    )
    .bind(accountId, d.licenseExpires, d.insurer, d.policyNumber, d.insuranceExpires, d.carMakeModel, d.carYear, d.carColor, d.plateNumber, d.seats, d.registrationExpires, new Date().toISOString())
    .run();
}

/** Sends the application back to the driver with a note saying what to fix. */
export async function requestChanges(accountId: string, note: string): Promise<void> {
  await requireDb()
    .prepare(
      `INSERT INTO driver_applications (account_id, review_note) VALUES (?, ?)
       ON CONFLICT (account_id) DO UPDATE SET review_note = excluded.review_note, submitted_at = NULL`,
    )
    .bind(accountId, note)
    .run();
}
