import "server-only";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Account, AccountRole } from "../types";
import { requireDb, type Row } from "./db";
import { hashPassword, verifyPassword } from "./password";

export const SESSION_HOURS = 12;
const RESET_HOURS = 24;

const newToken = () => randomBytes(32).toString("base64url");
/** Only hashes are stored, so a copy of the database can't be used to sign in. */
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

const ACCOUNT_COLUMNS = "id, email, full_name, phone, license_number, role, status, created_at";

function rowToAccount(r: Row): Account {
  return {
    id: String(r.id),
    email: String(r.email),
    fullName: String(r.full_name),
    phone: String(r.phone),
    licenseNumber: r.license_number as string | null,
    role: r.role as Account["role"],
    status: r.status as Account["status"],
    createdAt: String(r.created_at),
  };
}

/** Counts an attempt. Returns false once `limit` is passed inside the window. */
export async function withinLimit(key: string, limit: number, windowMinutes: number): Promise<boolean> {
  const now = Date.now();
  const row = await requireDb()
    .prepare(
      `INSERT INTO rate_limits (key, count, resets_at) VALUES (?1, 1, ?2)
       ON CONFLICT (key) DO UPDATE SET
         count = CASE WHEN resets_at <= ?3 THEN 1 ELSE count + 1 END,
         resets_at = CASE WHEN resets_at <= ?3 THEN ?2 ELSE resets_at END
       RETURNING count`,
    )
    .bind(key, now + windowMinutes * 60_000, now)
    .first();
  return Number(row?.count ?? 0) <= limit;
}

/** Adds a pending account. Returns false, changing nothing, when the email is already registered. */
export async function requestAccount(input: {
  email: string;
  password: string;
  fullName: string;
  phone: string;
  licenseNumber: string | null;
  role: Exclude<AccountRole, "owner">;
}): Promise<boolean> {
  const passwordHash = await hashPassword(input.password);
  const { meta } = await requireDb()
    .prepare(
      `INSERT INTO accounts (id, email, password_hash, full_name, phone, license_number, role, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?) ON CONFLICT (email) DO NOTHING`,
    )
    .bind(randomUUID(), input.email, passwordHash, input.fullName, input.phone, input.licenseNumber, input.role, new Date().toISOString())
    .run();
  return meta.changes > 0;
}

let decoyHash: Promise<string> | null = null;

/** Returns the account when the password is right, whatever its status. */
export async function checkCredentials(email: string, password: string): Promise<Account | null> {
  const row = await requireDb().prepare(`SELECT ${ACCOUNT_COLUMNS}, password_hash FROM accounts WHERE email = ?`).bind(email).first();
  if (!row) {
    // Do the same work for unknown emails so response time doesn't reveal who has an account.
    decoyHash ??= hashPassword(newToken());
    await verifyPassword(password, await decoyHash);
    return null;
  }
  return (await verifyPassword(password, String(row.password_hash))) ? rowToAccount(row) : null;
}

export async function createSession(accountId: string): Promise<string> {
  const db = requireDb();
  const token = newToken();
  const now = Date.now();
  await db.batch([
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now),
    db.prepare("INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)").bind(hashToken(token), accountId, now + SESSION_HOURS * 3_600_000),
  ]);
  return token;
}

/** Looked up on every request, so removing access takes effect immediately. */
export async function accountForSession(token: string): Promise<Account | null> {
  const account = await signedInAccount(token);
  return account?.status === "approved" ? account : null;
}

/** Includes drivers still waiting for approval, who may only add their own documents. Anything else uses accountForSession. */
export async function signedInAccount(token: string): Promise<Account | null> {
  const columns = ACCOUNT_COLUMNS.split(", ").map((c) => `a.${c}`).join(", ");
  const row = await requireDb()
    .prepare(
      `SELECT ${columns} FROM sessions s JOIN accounts a ON a.id = s.account_id
       WHERE s.token_hash = ? AND s.expires_at > ? AND (a.status = 'approved' OR (a.status = 'pending' AND a.role = 'driver'))`,
    )
    .bind(hashToken(token), Date.now())
    .first();
  return row ? rowToAccount(row) : null;
}

export async function deleteSession(token: string): Promise<void> {
  await requireDb().prepare("DELETE FROM sessions WHERE token_hash = ?").bind(hashToken(token)).run();
}

export async function listAccounts(): Promise<Account[]> {
  const { results } = await requireDb()
    .prepare(`SELECT ${ACCOUNT_COLUMNS} FROM accounts ORDER BY status = 'pending' DESC, full_name`)
    .all();
  return results.map(rowToAccount);
}

export async function getAccount(id: string): Promise<Account | null> {
  const row = await requireDb().prepare(`SELECT ${ACCOUNT_COLUMNS} FROM accounts WHERE id = ?`).bind(id).first();
  return row ? rowToAccount(row) : null;
}

/**
 * `submittedAt` is the version of a new driver's documents the owner looked at.
 * Returns false, changing nothing, if the driver has changed them since.
 */
export async function approveAccount(id: string, ownerId: string, submittedAt: string | null): Promise<boolean> {
  const { meta } = await requireDb()
    .prepare(
      `UPDATE accounts SET status = 'approved', approved_by = ?, approved_at = ? WHERE id = ? AND role <> 'owner'
       AND (role <> 'driver' OR status <> 'pending' OR EXISTS (SELECT 1 FROM driver_applications d WHERE d.account_id = accounts.id AND d.submitted_at = ?))`,
    )
    .bind(ownerId, new Date().toISOString(), id, submittedAt)
    .run();
  return meta.changes > 0;
}

/** Signs the person out everywhere and puts rides they haven't started back in the unassigned list. */
export async function disableAccount(id: string): Promise<void> {
  const db = requireDb();
  await db.batch([
    db.prepare("UPDATE accounts SET status = 'disabled' WHERE id = ? AND role <> 'owner'").bind(id),
    db.prepare("DELETE FROM sessions WHERE account_id = ?").bind(id),
    db.prepare("DELETE FROM password_resets WHERE account_id = ?").bind(id),
    db.prepare("UPDATE bookings SET driver_id = NULL, status = 'confirmed' WHERE driver_id = ? AND status = 'assigned'").bind(id),
    db.prepare("UPDATE vehicles SET driver_id = NULL WHERE driver_id = ?").bind(id),
  ]);
}

/** Removes a sign-up that was never approved. */
export async function declineAccount(id: string): Promise<void> {
  await requireDb().prepare("DELETE FROM accounts WHERE id = ? AND status = 'pending'").bind(id).run();
}

export async function createResetToken(accountId: string): Promise<string> {
  const db = requireDb();
  const token = newToken();
  await db.batch([
    db.prepare("DELETE FROM password_resets WHERE account_id = ?").bind(accountId),
    db.prepare("INSERT INTO password_resets (token_hash, account_id, expires_at) VALUES (?, ?, ?)").bind(hashToken(token), accountId, Date.now() + RESET_HOURS * 3_600_000),
  ]);
  return token;
}

/** Uses up a reset link and signs the person out everywhere. */
export async function resetPassword(token: string, password: string): Promise<boolean> {
  const db = requireDb();
  const used = await db
    .prepare("DELETE FROM password_resets WHERE token_hash = ? AND expires_at > ? RETURNING account_id")
    .bind(hashToken(token), Date.now())
    .first();
  if (!used) return false;
  const passwordHash = await hashPassword(password);
  await db.batch([
    db.prepare("UPDATE accounts SET password_hash = ? WHERE id = ?").bind(passwordHash, used.account_id),
    db.prepare("DELETE FROM sessions WHERE account_id = ?").bind(used.account_id),
  ]);
  return true;
}
