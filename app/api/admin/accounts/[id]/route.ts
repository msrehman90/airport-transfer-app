import { NextResponse } from "next/server";
import { z } from "zod";
import { approveAccount, createResetToken, declineAccount, disableAccount, getAccount } from "@/lib/server/accounts";
import { approvalBlocker } from "@/lib/driver-application";
import { getApplication, requestChanges } from "@/lib/server/applications";
import { requireRole, sameOrigin } from "@/lib/server/auth";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";

export const dynamic = "force-dynamic";

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("approve"), submittedAt: z.string().max(40).nullish() }),
  z.object({ action: z.literal("changes"), note: z.string().trim().min(3, "Say what the driver needs to fix").max(500) }),
  z.object({ action: z.literal("decline") }),
  z.object({ action: z.literal("disable") }),
  z.object({ action: z.literal("reset") }),
]);

/** POST /api/admin/accounts/[id] — approve, send back, decline or turn off an account, or create a password link. Owner only. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return jsonError("Request blocked.", 403);
  try {
    const owner = await requireRole("owner");
    if (!owner) return jsonError("Unauthorized", 401);
    const body = await readJson(request);
    const input = bodySchema.parse(body);
    const { action } = input;
    const account = await getAccount((await params).id);
    if (!account) return jsonError("Account not found.", 404);

    if (action === "reset") {
      if (account.status !== "approved") return jsonError("Approve this account first.", 409);
      const token = await createResetToken(account.id);
      // The token goes after "#", which browsers never send to servers, so it stays out of logs.
      return NextResponse.json({ link: `${request.headers.get("origin")}/reset#${token}` });
    }
    if (account.role === "owner") return jsonError("The owner account can't be changed here.", 409);
    if (input.action === "approve") {
      if (account.role === "driver" && account.status === "pending") {
        const blocker = approvalBlocker(await getApplication(account.id));
        if (blocker) return jsonError(blocker, 409);
      }
      if (!(await approveAccount(account.id, owner.id, input.submittedAt ?? null))) {
        return jsonError("The driver changed their documents. Check them again before approving.", 409);
      }
    } else if (input.action === "changes") {
      if (account.role !== "driver" || account.status === "disabled") return jsonError("Only a driver's documents can be sent back.", 409);
      await requestChanges(account.id, input.note);
    }
    else if (action === "disable") await disableAccount(account.id);
    else if (account.status !== "pending") return jsonError("Only waiting requests can be declined.", 409);
    else await declineAccount(account.id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleRouteError(err);
  }
}
