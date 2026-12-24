import { NextResponse } from "next/server";
import { listAccounts } from "@/lib/server/accounts";
import { listApplications } from "@/lib/server/applications";
import { requireRole } from "@/lib/server/auth";
import { handleRouteError, jsonError } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** GET /api/admin/accounts — everyone with an account or waiting for one. Owner only. */
export async function GET() {
  try {
    if (!(await requireRole("owner"))) return jsonError("Unauthorized", 401);
    const [accounts, applications] = await Promise.all([listAccounts(), listApplications()]);
    return NextResponse.json({ accounts, applications });
  } catch (err) {
    return handleRouteError(err);
  }
}
