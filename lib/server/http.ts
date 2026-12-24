import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { firstZodError, zodFieldErrors } from "../validation";
import { QuoteError } from "./quote";

export function jsonError(message: string, status = 400, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/** Sends a private file. PDFs download instead of opening inside the site. */
export function documentResponse(file: { contentType: string; bytes: Buffer } | null, name: string) {
  if (!file) return jsonError("File not found.", 404);
  const pdf = file.contentType === "application/pdf";
  return new NextResponse(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": pdf ? `attachment; filename="${name}.pdf"` : "inline",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}

/** Converts known error types into consistent JSON API errors. */
export function handleRouteError(err: unknown) {
  if (err instanceof ZodError) {
    return jsonError(firstZodError(err), 400, { fieldErrors: zodFieldErrors(err) });
  }
  if (err instanceof QuoteError) {
    return jsonError(err.message, err.status, err.field ? { fieldErrors: { [err.field]: err.message } } : {});
  }
  console.error("[api] unexpected error", err);
  return jsonError("Something went wrong. Please try again or call us.", 500);
}
