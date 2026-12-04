import { recordApiRequest, renderPrometheusMetrics } from "@/server/observability/metrics";
import { getPlatformSnapshot } from "@/server/store/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { bundle, health } = await getPlatformSnapshot();
    recordApiRequest("/api/metrics", 200);
    const text = renderPrometheusMetrics({
      backendMode: health.backendMode,
      modelDisabled: bundle.systemState.modelDisabled,
      queueLength: bundle.queue.length,
      rejectsCount: bundle.ingestRejects.length,
    });
    return new Response(text, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; version=0.0.4; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    recordApiRequest("/api/metrics", 500);
    const message = error instanceof Error ? error.message : "Metrics export failed";
    return new Response(`# ERROR ${message}\n`, { status: 500 });
  }
}
