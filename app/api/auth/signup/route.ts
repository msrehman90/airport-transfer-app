import { NextResponse } from "next/server";
import { requestAccount, withinLimit } from "@/lib/server/accounts";
import { alertAccountRequest } from "@/lib/server/alerts";
import { clientIp, sameOrigin } from "@/lib/server/auth";
import { databaseReady } from "@/lib/server/db";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";
import { signupSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/signup — request a driver or staff account. It can't be used until the owner approves it.
 * The reply is the same for a new or existing email, so it doesn't reveal who has an account.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return jsonError("Request blocked.", 403);
  if (!databaseReady()) return jsonError("Sign-up needs the database. Run npm run preview.", 503);
  const body = await readJson(request);
  if (!body) return jsonError("Invalid JSON body");
  try {
    const input = signupSchema.parse(body);
    if (!(await withinLimit(`signup:${clientIp(request)}`, 5, 60))) return jsonError("Too many requests. Try again in an hour.", 429);
    const account = { ...input, licenseNumber: input.licenseNumber || null };
    if (await requestAccount(account)) alertAccountRequest(account);
    return NextResponse.json({ ok: true }, { status: 202 });
  } catch (err) {
    return handleRouteError(err);
  }
}
