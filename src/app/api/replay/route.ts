import { replayRequestSchema } from "@/lib/schemas";
import { jsonError, jsonOk } from "@/server/api/http";
import { replayScenarioInStore } from "@/server/store/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const raw = (await request.json()) as unknown;
    const parsed = replayRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError(
        "/api/replay",
        parsed.error.issues[0]?.message ?? "Invalid scenario parameter",
        400,
      );
    }

    const { bundle, health } = await replayScenarioInStore(parsed.data.scenario);
    return jsonOk("/api/replay", {
      ok: true,
      backendMode: health.backendMode,
      degradedReason: health.degradedReason,
      systemState: bundle.systemState,
      queue: bundle.queue,
      fusionLog: bundle.fusionLog,
      reports: bundle.reports,
      workOrders: bundle.workOrders,
      cases: bundle.cases,
      caseAudit: bundle.caseAudit,
      ingestRejects: bundle.ingestRejects,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Scenario replay failed";
    return jsonError("/api/replay", message, 500);
  }
}
