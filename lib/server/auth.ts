import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import type { NextResponse } from "next/server";
import type { Account, AccountRole } from "../types";
import { SESSION_HOURS, accountForSession, signedInAccount } from "./accounts";
import { databaseReady } from "./db";

/** The __Host- prefix makes browsers insist on HTTPS and this exact site. Local http testing can't use it. */
const SECURE_COOKIE = "__Host-rz_session";
const LOCAL_COOKIE = "rz_session";

const isLocalHost = (host: string | null) => /^(localhost|127\.0\.0\.1)(:|$)/.test(host ?? "");

export async function sessionToken(): Promise<string | null> {
  const [store, head] = await Promise.all([cookies(), headers()]);
  const local = isLocalHost(head.get("host"));
  return store.get(local ? LOCAL_COOKIE : SECURE_COOKIE)?.value ?? null;
}

export function setSessionCookie(request: Request, response: NextResponse, token: string | null): void {
  const local = isLocalHost(request.headers.get("host"));
  response.cookies.set(local ? LOCAL_COOKIE : SECURE_COOKIE, token ?? "", {
    httpOnly: true,
    sameSite: "lax",
    secure: !local,
    path: "/",
    maxAge: token ? SESSION_HOURS * 3600 : 0,
  });
}

/** The signed-in, approved account. Role and approval are read from the database, never from the browser. */
export async function currentAccount(): Promise<Account | null> {
  if (!databaseReady()) return null;
  const token = await sessionToken();
  return token ? accountForSession(token) : null;
}

/** A driver, approved or still waiting. Use only for the driver's own documents. */
export async function currentDriverOrApplicant(): Promise<Account | null> {
  const account = await signedInOrWaiting();
  return account?.role === "driver" ? account : null;
}

/** Who is signed in, including drivers waiting for approval. Never use this to grant access to anything else. */
export async function signedInOrWaiting(): Promise<Account | null> {
  if (!databaseReady()) return null;
  const token = await sessionToken();
  return token ? signedInAccount(token) : null;
}

export async function requireRole(...roles: AccountRole[]): Promise<Account | null> {
  const account = await currentAccount();
  return account && roles.includes(account.role) ? account : null;
}

/** Dispatch: staff and the owner. Drivers never qualify. */
export const requireDispatch = () => requireRole("staff", "owner");

/** Blocks other websites from sending changes with a signed-in person's cookie. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host === (request.headers.get("host") ?? new URL(request.url).host);
  } catch {
    return false;
  }
}

export function clientIp(request: Request): string {
  return request.headers.get("cf-connecting-ip") ?? "local";
}

export function safeEqual(a: string, b: string): boolean {
  const digest = (v: string) => createHash("sha256").update(v).digest();
  return timingSafeEqual(digest(a), digest(b));
}
