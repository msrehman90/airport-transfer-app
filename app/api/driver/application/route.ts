import { NextResponse } from "next/server";
import { missingDocuments } from "@/lib/driver-application";
import { withinLimit } from "@/lib/server/accounts";
import { alertDriverDocuments } from "@/lib/server/alerts";
import { getApplication, submitApplication } from "@/lib/server/applications";
import { currentDriverOrApplicant, sameOrigin } from "@/lib/server/auth";
import { handleRouteError, jsonError, readJson } from "@/lib/server/http";
import { driverDetailsSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

/** GET /api/driver/application — the signed-in driver's own details and list of files. */
export async function GET() {
  try {
    const driver = await currentDriverOrApplicant();
    if (!driver) return jsonError("Unauthorized", 401);
    return NextResponse.json({ application: await getApplication(driver.id) });
  } catch (err) {
    return handleRouteError(err);
  }
}

/** POST /api/driver/application — save the details and send everything to the owner to check. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return jsonError("Request blocked.", 403);
  try {
    const driver = await currentDriverOrApplicant();
    if (!driver) return jsonError("Unauthorized", 401);
    const details = driverDetailsSchema.parse(await readJson(request));
    const missing = missingDocuments((await getApplication(driver.id)).documents);
    if (missing.length) return jsonError(`Still needed: ${missing.join("; ")}.`, 409);
    if (!(await withinLimit(`submit:${driver.id}`, 10, 60))) return jsonError("Too many attempts. Try again in an hour.", 429);
    await submitApplication(driver.id, details);
    alertDriverDocuments(driver, details);
    return NextResponse.json({ application: await getApplication(driver.id) });
  } catch (err) {
    return handleRouteError(err);
  }
}
