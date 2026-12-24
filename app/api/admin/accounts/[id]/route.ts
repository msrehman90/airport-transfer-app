import { NextResponse } from "next/server";
import { z } from "zod";
import { approveAccount, createResetToken, declineAccount, disableAccount, getAccount } from "@/lib/server/accounts";
import { requireRole, sameOrigin } from "@/lib/server/auth";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

const bodySchema = z.object({ action: z.enum(["approve", "decline", "disable", "reset"]) });

/** POST /api/admin/accounts/[id] — approve, decline or turn off an account, or create a password link. Owner only. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return jsonError("Request blocked.", 403);
  try {
    const owner = await requireRole("owner");
    if (!owner) return jsonError("Unauthorized", 401);
    const body = await readJson(request);
    const { action } = bodySchema.parse(body);
    const account = await getAccount((await params).id);
    if (!account) return jsonError("Account not found.", 404);

    if (action === "reset") {
      if (account.status !== "approved") return jsonError("Approve this account first.", 409);
      const token = await createResetToken(account.id);
      // The token goes after "#", which browsers never send to servers, so it stays out of logs.
      return NextResponse.json({ link: `${request.headers.get("origin")}/reset#${token}` });
    }
    if (account.role === "owner") return jsonError("The owner account can't be changed here.", 409);
    if (action === "approve") await approveAccount(account.id, owner.id);
    else if (action === "disable") await disableAccount(account.id);
    else if (account.status !== "pending") return jsonError("Only waiting requests can be declined.", 409);
    else await declineAccount(account.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
