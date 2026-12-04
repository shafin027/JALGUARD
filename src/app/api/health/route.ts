import policy from "@/lib/policy.json";
import { jsonError, jsonOk } from "@/server/api/http";
import { getPlatformSnapshot } from "@/server/store/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { bundle, health } = await getPlatformSnapshot();
    const status = health.backendMode === "degraded-memory" ? "degraded" : "ok";
    return jsonOk("/api/health", {
      status,
      policyVersion: policy.version,
      activeScenario: bundle.systemState.activeScenario,
      globalIngestStatus: bundle.systemState.globalIngestStatus,
      modelDisabled: bundle.systemState.modelDisabled,
      backendMode: health.backendMode,
      degradedReason: health.degradedReason,
      postgres: {
        connected: health.postgres.connected,
        mode: health.postgres.mode,
        diagnostic: health.postgres.diagnostic,
      },
      supabaseRest: health.supabaseRest,
      counts: {
        dmas: bundle.dmas.length,
        metrics: bundle.metrics.length,
        generatedMetrics: bundle.metrics.filter((m) => m.generated).length,
        reports: bundle.reports.length,
        workOrders: bundle.workOrders.length,
        cases: bundle.cases.length,
        ingestRejects: bundle.ingestRejects.length,
      },
      checkedAt: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Health check failed";
    return jsonError("/api/health", message, 500);
  }
}
