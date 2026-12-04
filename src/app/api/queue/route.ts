import { jsonError, jsonOk } from "@/server/api/http";
import { getPlatformSnapshot } from "@/server/store/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { bundle, health } = await getPlatformSnapshot();
    return jsonOk("/api/queue", {
      ok: true,
      backendMode: health.backendMode,
      degradedReason: health.degradedReason,
      systemState: bundle.systemState,
      queue: bundle.queue,
      fusionLog: bundle.fusionLog,
      dmas: bundle.dmas,
      crews: bundle.crews,
      criticalSites: bundle.criticalSites,
      pressureEvents: bundle.pressureEvents,
      reports: bundle.reports,
      workOrders: bundle.workOrders,
      cases: bundle.cases,
      caseAudit: bundle.caseAudit,
      ingestRejects: bundle.ingestRejects,
      boundaries: bundle.boundaries,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch queue snapshot";
    return jsonError("/api/queue", message, 500);
  }
}
