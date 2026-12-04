import { jsonError, jsonOk } from "@/server/api/http";
import { getPlatformSnapshot } from "@/server/store/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { bundle, health } = await getPlatformSnapshot();
    return jsonOk("/api/cases", {
      ok: true,
      backendMode: health.backendMode,
      cases: bundle.cases,
      caseAudit: bundle.caseAudit,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to load cases";
    return jsonError("/api/cases", message, 500);
  }
}
