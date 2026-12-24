import { NextResponse } from "next/server";
import { listAccounts } from "@/lib/server/accounts";
import { requireRole } from "@/lib/server/auth";
import { handleRouteError, jsonError } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** GET /api/admin/accounts — everyone with an account or waiting for one. Owner only. */
export async function GET() {
  try {
    if (!(await requireRole("owner"))) return jsonError("Unauthorized", 401);
    return NextResponse.json({ accounts: await listAccounts() });
  } catch (err) {
    return handleRouteError(err);
  }
}
