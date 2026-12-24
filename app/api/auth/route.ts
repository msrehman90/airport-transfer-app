import { NextResponse } from "next/server";
import { checkCredentials, createSession, deleteSession, withinLimit } from "@/lib/server/accounts";
import { clientIp, sameOrigin, sessionToken, setSessionCookie, signedInOrWaiting } from "@/lib/server/auth";
import { databaseReady } from "@/lib/server/db";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";
import type { Account } from "@/lib/types";
import { loginSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

const sessionInfo = (a: Account) => ({ id: a.id, role: a.role, fullName: a.fullName, approved: a.status === "approved" });

/** GET /api/auth — who is signed in. */
export async function GET() {
  try {
    const account = await signedInOrWaiting();
    return NextResponse.json({ session: account ? sessionInfo(account) : null });
  } catch (err) {
    return handleRouteError(err);
  }
}

/** POST /api/auth — sign in with email and password. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return jsonError("Request blocked.", 403);
  if (!databaseReady()) return jsonError("Sign-in needs the database. Run npm run preview.", 503);
  const body = await readJson(request);
  if (!body) return jsonError("Invalid JSON body");
  try {
    const { email, password } = loginSchema.parse(body);
    const ip = clientIp(request);
    const allowed = await Promise.all([
      withinLimit(`login:${email}:${ip}`, 8, 15),
      withinLimit(`login:${ip}`, 30, 15),
      withinLimit(`login:${email}`, 60, 15),
    ]);
    if (allowed.includes(false)) return jsonError("Too many attempts. Wait 15 minutes and try again.", 429);

    const account = await checkCredentials(email, password);
    if (!account) return jsonError("Incorrect email or password.", 401);
    // Waiting drivers get in only as far as their own documents (see currentDriverOrApplicant).
    if (account.status === "pending" && account.role !== "driver") return jsonError("Your account is waiting for approval.", 403);
    if (account.status === "disabled") return jsonError("This account has been turned off. Contact dispatch.", 403);

    const response = NextResponse.json({ session: sessionInfo(account) });
    setSessionCookie(request, response, await createSession(account.id));
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}

/** DELETE /api/auth — sign out. */
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return jsonError("Request blocked.", 403);
  try {
    const token = await sessionToken();
    if (token && databaseReady()) await deleteSession(token);
    const response = NextResponse.json({ ok: true });
    setSessionCookie(request, response, null);
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
