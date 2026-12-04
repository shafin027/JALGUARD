import modelJson from "@/lib/risk-model.json";
import { jsonOk } from "@/server/api/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public model card for the R5 trained scorer. Weights and metrics come from
 * the committed artifact (src/lib/risk-model.json) — no runtime state.
 */
export async function GET() {
  const model = modelJson as {
    version: string;
    trainedAt: string;
    threshold: number;
    features: string[];
    weights: number[];
    bias: number;
    dataset: Record<string, unknown>;
    testMetrics: Record<string, number>;
  };

  return jsonOk("/api/model", {
    ok: true,
    model: {
      version: model.version,
      trainedAt: model.trainedAt,
      threshold: model.threshold,
      features: model.features,
      weights: model.weights,
      bias: model.bias,
      dataset: model.dataset,
      testMetrics: model.testMetrics,
      fallbackAvailable: true,
      influence: "bounded ±0.08 confidence, physical-leak patterns only",
    },
  });
}
