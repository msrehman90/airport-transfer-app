import { isDocumentKind } from "@/lib/driver-application";
import { readDocument } from "@/lib/server/applications";
import { requireRole } from "@/lib/server/auth";
import { documentResponse, handleRouteError, jsonError } from "@/lib/server/http";

export const dynamic = "force-dynamic";

/** GET /api/admin/accounts/[id]/documents/[kind] — a driver's file. Owner only: staff can't open these. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string; kind: string }> }) {
  try {
    if (!(await requireRole("owner"))) return jsonError("Unauthorized", 401);
    const { id, kind } = await params;
    return documentResponse(isDocumentKind(kind) ? await readDocument(id, kind) : null, kind);
  } catch (err) {
    return handleRouteError(err);
  }
}
