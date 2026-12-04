import { resilienceRequestSchema } from "@/lib/schemas";
import { jsonError, jsonOk } from "@/server/api/http";
import { toggleResilienceInStore } from "@/server/store/repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const raw = (await request.json()) as unknown;
    const parsed = resilienceRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return jsonError(
        "/api/resilience",
        parsed.error.issues[0]?.message ?? "Invalid resilience toggle payload",
        400,
      );
    }

    const { bundle, health } = await toggleResilienceInStore(parsed.data);
    return jsonOk("/api/resilience", {
      ok: true,
      backendMode: health.backendMode,
      degradedReason: health.degradedReason,
      systemState: bundle.systemState,
      queue: bundle.queue,
      fusionLog: bundle.fusionLog,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to toggle resilience mode";
    return jsonError("/api/resilience", message, 500);
  }
}
