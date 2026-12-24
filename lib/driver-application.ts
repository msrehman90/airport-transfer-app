import { SERVICE_TIMEZONE } from "./format";

/** Everything a driver uploads before the owner can approve them. */
export const DOCUMENTS = [
  { kind: "license_front", label: "Driver's license, front", photoOnly: false },
  { kind: "license_back", label: "Driver's license, back", photoOnly: false },
  { kind: "insurance", label: "Insurance certificate", photoOnly: false },
  { kind: "registration", label: "Vehicle registration", photoOnly: false },
  { kind: "car_front", label: "Car front, with plate", photoOnly: true },
  { kind: "car_rear", label: "Car rear, with plate", photoOnly: true },
  { kind: "car_interior", label: "Car interior", photoOnly: true },
] as const;

export type DocumentKind = (typeof DOCUMENTS)[number]["kind"];

export const isDocumentKind = (v: string): v is DocumentKind => DOCUMENTS.some((d) => d.kind === v);

/** Files are stored as base64, which adds a third. This keeps them under the database's 2 MB row limit. */
export const MAX_DOCUMENT_BYTES = 1_400_000;

export interface UploadedDocument {
  kind: DocumentKind;
  contentType: "image/jpeg" | "application/pdf";
  uploadedAt: string;
}

export interface DriverDetails {
  licenseExpires: string;
  insurer: string;
  policyNumber: string;
  insuranceExpires: string;
  carMakeModel: string;
  carYear: number;
  carColor: string;
  plateNumber: string;
  seats: number;
  registrationExpires: string;
}

export interface DriverApplication {
  /** Null until the driver submits for the first time. */
  details: DriverDetails | null;
  documents: UploadedDocument[];
  submittedAt: string | null;
  reviewNote: string | null;
}

const EXPIRES = [
  ["licenseExpires", "Driver's license"],
  ["insuranceExpires", "Insurance"],
  ["registrationExpires", "Registration"],
] as const;

/** Today's date where the business runs, as YYYY-MM-DD. */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: SERVICE_TIMEZONE }).format(new Date());

export function expiredItems(details: DriverDetails | null): string[] {
  if (!details) return [];
  return EXPIRES.filter(([key]) => details[key] < today()).map(([, label]) => label);
}

export function missingDocuments(documents: UploadedDocument[]): string[] {
  return DOCUMENTS.filter((d) => !documents.some((u) => u.kind === d.kind)).map((d) => d.label);
}

/** Why a driver can't be approved yet, or null when everything is in. */
export function approvalBlocker(app: DriverApplication | undefined): string | null {
  if (!app?.submittedAt || !app.details) return "Waiting for the driver to submit their documents.";
  const missing = missingDocuments(app.documents);
  if (missing.length) return `Missing: ${missing.join("; ")}.`;
  const expired = expiredItems(app.details);
  return expired.length ? `Expired: ${expired.join(", ")}.` : null;
}
