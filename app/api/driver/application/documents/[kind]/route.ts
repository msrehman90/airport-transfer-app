import { NextResponse } from "next/server";
import { DOCUMENTS, MAX_DOCUMENT_BYTES, isDocumentKind } from "@/lib/driver-application";
import { withinLimit } from "@/lib/server/accounts";
import { documentType, getApplication, readDocument, saveDocument } from "@/lib/server/applications";
import { currentDriverOrApplicant, sameOrigin } from "@/lib/server/auth";
import { documentResponse, handleRouteError, jsonError } from "@/lib/server/http";

export const dynamic = "force-dynamic";

const MAX_BASE64 = Math.ceil(MAX_DOCUMENT_BYTES / 3) * 4;
type Params = { params: Promise<{ kind: string }> };

/** GET — the signed-in driver's own file. */
export async function GET(_request: Request, { params }: Params) {
  try {
    const driver = await currentDriverOrApplicant();
    if (!driver) return jsonError("Unauthorized", 401);
    const { kind } = await params;
    return documentResponse(isDocumentKind(kind) ? await readDocument(driver.id, kind) : null, kind);
  } catch (err) {
    return handleRouteError(err);
  }
}

/** PUT — add or replace one file. The body is the file as base64 text. */
export async function PUT(request: Request, { params }: Params) {
  if (!sameOrigin(request)) return jsonError("Request blocked.", 403);
  try {
    const driver = await currentDriverOrApplicant();
    if (!driver) return jsonError("Unauthorized", 401);
    const { kind } = await params;
    const document = DOCUMENTS.find((d) => d.kind === kind);
    if (!document) return jsonError("Unknown document.", 404);
    if (Number(request.headers.get("content-length") ?? 0) > MAX_BASE64) return jsonError("This file is too large.", 413);
    if (!(await withinLimit(`upload:${driver.id}`, 60, 60))) return jsonError("Too many uploads. Try again in an hour.", 429);
    const base64 = await request.text();
    if (base64.length > MAX_BASE64) return jsonError("This file is too large.", 413);
    const type = documentType(base64);
    if (!type || (document.photoOnly && type !== "image/jpeg")) return jsonError(document.photoOnly ? "Upload a photo." : "Upload a photo or a PDF.", 415);
    if (!(await saveDocument(driver.id, document.kind, type, base64))) return jsonError("Uploads are full right now. Contact dispatch.", 507);
    return NextResponse.json({ application: await getApplication(driver.id) });
  } catch (err) {
    return handleRouteError(err);
  }
}
