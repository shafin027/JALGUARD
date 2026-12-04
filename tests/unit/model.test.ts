import { describe, expect, it } from "vitest";
import modelJson from "@/lib/risk-model.json";
import { featuresFromTemporal, scoreRisk, type RiskModel } from "@/server/intel/r5-ml";
import { R5_FEATURE_NAMES, type RiskFeatureVector } from "@/server/intel/r5-features";
import { assessTemporalRole } from "@/server/intel/r1-temporal";
import { buildBaselineBundle } from "@/server/replay/scenarios";
import type { InferenceMetricInput } from "@/lib/types";

const MODEL = modelJson as RiskModel;

const LEAK_LIKE: RiskFeatureVector = {
  nfUpliftPct: 18,
  madZ: 9.4,
  cusum: 15,
  lossWideningPct: 105,
  meteredUpliftPct: 1,
};

const ARTIFACT_LIKE: RiskFeatureVector = {
  nfUpliftPct: 0.6,
  madZ: 0.4,
  cusum: 1,
  lossWideningPct: -180,
  meteredUpliftPct: 37,
};

describe("R5 trained leak-onset model", () => {
  it("ships a trained artifact with sane structure and recorded metrics", () => {
    expect(MODEL.version).toContain("logreg");
    expect(MODEL.features).toEqual([...R5_FEATURE_NAMES]);
    expect(MODEL.weights).toHaveLength(R5_FEATURE_NAMES.length);
    expect(MODEL.means).toHaveLength(R5_FEATURE_NAMES.length);
    expect(MODEL.stds.every((s) => s > 0)).toBe(true);
    expect(MODEL.trainedAt).not.toBe("unset");
    expect(MODEL.testMetrics.accuracy ?? 0).toBeGreaterThanOrEqual(0.85);
    expect(MODEL.testMetrics.recall ?? 0).toBeGreaterThanOrEqual(0.8);
  });

  it("scores a leak signature high and an artifact signature low", () => {
    const leak = scoreRisk(LEAK_LIKE);
    const artifact = scoreRisk(ARTIFACT_LIKE);
    expect(leak.status).toBe("active");
    expect(leak.probability).toBeGreaterThan(0.7);
    expect(artifact.probability).toBeLessThan(0.3);
  });

  it("is deterministic and exposes per-feature contributions", () => {
    const first = scoreRisk(LEAK_LIKE);
    const second = scoreRisk(LEAK_LIKE);
    expect(first.probability).toBe(second.probability);
    expect(first.contributions).toHaveLength(R5_FEATURE_NAMES.length);
    expect(first.contribution.roleId).toBe("R5");
    expect(first.contribution.signals.length).toBeGreaterThan(0);
  });

  it("degrades to the heuristic fallback when the artifact is unavailable", () => {
    const fallback = scoreRisk(LEAK_LIKE, null);
    expect(fallback.status).toBe("fallback");
    expect(fallback.modelVersion).toBeNull();
    expect(fallback.probability).toBeGreaterThan(0);
    expect(fallback.probability).toBeLessThanOrEqual(0.9);
    expect(fallback.contribution.status).toBe("fallback");
  });

  it("rejects a malformed artifact instead of silently scoring with it", () => {
    const broken = { ...MODEL, weights: [] } as unknown as RiskModel;
    expect(scoreRisk(LEAK_LIKE, broken).status).toBe("fallback");
  });

  it("maps the R1 temporal assessment onto the same feature space", () => {
    const bundle = buildBaselineBundle();
    const gul = bundle.metrics
      .filter((m) => m.dmaId === "DMA-GUL-014")
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts)) as InferenceMetricInput[];

    const temporal = assessTemporalRole("DMA-GUL-014", gul);
    const features = featuresFromTemporal(temporal);
    expect(features.nfUpliftPct).toBeCloseTo(18.1, 0);

    const scored = scoreRisk(features);
    expect(scored.probability).toBeGreaterThan(0.7);
  });
});
