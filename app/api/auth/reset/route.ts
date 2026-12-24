import { NextResponse } from "next/server";
import { resetPassword, withinLimit } from "@/lib/server/accounts";
import { clientIp, sameOrigin } from "@/lib/server/auth";
import { databaseReady } from "@/lib/server/db";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";
import { resetSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** POST /api/auth/reset — choose a new password with a one-time link from the owner. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return jsonError("Request blocked.", 403);
  if (!databaseReady()) return jsonError("Password reset needs the database.", 503);
  const body = await readJson(request);
  if (!body) return jsonError("Invalid JSON body");
  try {
    const { token, password } = resetSchema.parse(body);
    if (!(await withinLimit(`reset:${clientIp(request)}`, 10, 60))) return jsonError("Too many attempts. Try again in an hour.", 429);
    if (!(await resetPassword(token, password))) return jsonError("This link has expired or was already used. Ask for a new one.", 410);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
