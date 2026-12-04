import { jsonError, jsonOk } from "@/server/api/http";
import { runHoldoutSelfTest } from "@/server/replay/scenarios";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const report = runHoldoutSelfTest();
    return jsonOk("/api/holdout", { ok: true, ...report });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Holdout validation failed";
    return jsonError("/api/holdout", message, 500);
  }
}
