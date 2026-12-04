import { jsonError, jsonOk } from "@/server/api/http";
import { getPlatformSnapshot } from "@/server/store/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { bundle, health } = await getPlatformSnapshot();
    const dma = bundle.dmas.find((d) => d.dmaId === id);
    if (!dma) {
      return jsonError("/api/dmas/[id]", `DMA ${id} not found`, 404);
    }

    const queueRow = bundle.queue.find((q) => q.dmaId === id) ?? null;
    const recentMetrics = bundle.metrics
      .filter((m) => m.dmaId === id)
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))
      .slice(-14)
      .map(({ groundTruthTag: _stripped, ...safe }) => safe);
    const reports = bundle.reports.filter((r) => r.dmaResolved === id);
    const workOrders = bundle.workOrders.filter((w) => w.dmaId === id);
    const criticalSites = bundle.criticalSites.filter((s) => s.dmaId === id);
    const pressureEvents = bundle.pressureEvents.filter((p) => p.dmaId === id);

    return jsonOk("/api/dmas/[id]", {
      ok: true,
      backendMode: health.backendMode,
      dma,
      queueRow,
      recentMetrics,
      reports,
      workOrders,
      criticalSites,
      pressureEvents,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to inspect DMA";
    return jsonError("/api/dmas/[id]", message, 500);
  }
}
