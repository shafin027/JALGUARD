import modelJson from "@/lib/risk-model.json";
import type { TemporalAssessment } from "./r1-temporal";
import { R5_FEATURE_NAMES, toFeatureArray, type RiskFeatureVector } from "./r5-features";
import type { RoleContribution } from "@/lib/types";

/**
 * R5 · ML leak-onset scorer.
 *
 * A small logistic-regression model trained in TypeScript (`npm run train`)
 * on the Data_Pack 56-day generated history. It scores ONLY the temporal
 * signature family; hydraulic and citizen rules remain their own roles.
 *
 * This module is deliberately thin and dependency-free: inference is a dot
 * product, fully deterministic and CPU-trivial. If the model artifact is
 * missing or malformed, `scoreRisk` reports `fallback` and returns a
 * heuristic probability — fusion then treats R5 as a degraded role instead of
 * failing.
 */

export interface RiskModel {
  version: string;
  features: string[];
  means: number[];
  stds: number[];
  weights: number[];
  bias: number;
  threshold: number;
  trainedAt: string;
  dataset: Record<string, unknown>;
  testMetrics: Record<string, number>;
}

export interface MlContribution {
  feature: string;
  value: number;
  weight: number;
  logitContribution: number;
}

export interface MlAssessment {
  modelVersion: string | null;
  status: "active" | "fallback";
  probability: number;
  contributions: MlContribution[];
  contribution: RoleContribution;
}

const DEFAULT_MODEL = modelJson as RiskModel;

function sigmoid(x: number): number {
  if (x >= 0) {
    const z = Math.exp(-x);
    return 1 / (1 + z);
  }
  const z = Math.exp(x);
  return z / (1 + z);
}

function isUsableModel(model: RiskModel | null): model is RiskModel {
  if (!model) return false;
  return (
    Array.isArray(model.weights) &&
    model.weights.length === R5_FEATURE_NAMES.length &&
    Array.isArray(model.means) &&
    model.means.length === R5_FEATURE_NAMES.length &&
    Array.isArray(model.stds) &&
    model.stds.length === R5_FEATURE_NAMES.length &&
    model.version.includes("logreg")
  );
}

/**
 * Heuristic used only when the model artifact is unavailable. Mirrors the
 * pre-ML R1 signature so behaviour degrades rather than disappears.
 */
function heuristicProbability(f: RiskFeatureVector): number {
  const upliftTerm = Math.max(0, f.nfUpliftPct) / 40;
  const zTerm = Math.max(0, f.madZ - 2) / 6;
  const lossTerm = Math.max(0, f.lossWideningPct) / 100;
  return Math.min(0.9, Math.max(0.05, 0.12 + 0.55 * upliftTerm + 0.2 * zTerm + 0.15 * lossTerm));
}

export function scoreRisk(
  features: RiskFeatureVector,
  model: RiskModel | null = DEFAULT_MODEL,
): MlAssessment {
  const values = toFeatureArray(features);

  if (!isUsableModel(model)) {
    const probability = Number(heuristicProbability(features).toFixed(3));
    return {
      modelVersion: null,
      status: "fallback",
      probability,
      contributions: [],
      contribution: {
        roleId: "R5",
        roleName: "ML Leak-Onset Scorer",
        status: "fallback",
        score: probability,
        summary: "Model artifact unavailable — heuristic fallback active; fusion still runs.",
        signals: ["fallback heuristic (no model artifact)"],
      },
    };
  }

  let logit = model.bias;
  const contributions: MlContribution[] = [];
  for (let i = 0; i < R5_FEATURE_NAMES.length; i += 1) {
    const name = R5_FEATURE_NAMES[i] ?? `f${i}`;
    const raw = values[i] ?? 0;
    const mean = model.means[i] ?? 0;
    const std = Math.max(1e-6, model.stds[i] ?? 1);
    const weight = model.weights[i] ?? 0;
    const z = (raw - mean) / std;
    const part = weight * z;
    logit += part;
    contributions.push({
      feature: name,
      value: Number(raw.toFixed(3)),
      weight: Number(weight.toFixed(4)),
      logitContribution: Number(part.toFixed(4)),
    });
  }

  const probability = Number(sigmoid(logit).toFixed(3));
  const ranked = [...contributions].sort(
    (a, b) => Math.abs(b.logitContribution) - Math.abs(a.logitContribution),
  );
  const signals = ranked
    .slice(0, 2)
    .map(
      (c) =>
        `${c.feature} ${c.value} → ${c.logitContribution >= 0 ? "+" : ""}${c.logitContribution} logit`,
    );

  return {
    modelVersion: model.version,
    status: "active",
    probability,
    contributions,
    contribution: {
      roleId: "R5",
      roleName: "ML Leak-Onset Scorer",
      status: "active",
      score: probability,
      summary: `P(leak onset)=${probability.toFixed(2)} · ${model.version} · 5 temporal features`,
      signals,
    },
  };
}

/** Map the R1 temporal assessment onto the model's feature space. */
export function featuresFromTemporal(temporal: TemporalAssessment): RiskFeatureVector {
  const lossBase = temporal.baselineApparentLoss;
  const lossLatest = temporal.latestApparentLoss;
  const lossWideningPct =
    lossBase !== null && lossLatest !== null && Math.abs(lossBase) > 1
      ? Math.max(-150, Math.min(500, (lossLatest / lossBase - 1) * 100))
      : 0;

  return {
    nfUpliftPct: Math.max(-80, Math.min(300, temporal.nightFlowUpliftPct)),
    madZ: Math.max(-10, Math.min(40, temporal.nightFlowMadZ)),
    cusum: Math.max(0, Math.min(80, temporal.cusumScore)),
    lossWideningPct,
    meteredUpliftPct: Math.max(-80, Math.min(300, temporal.meteredUpliftPct)),
  };
}
