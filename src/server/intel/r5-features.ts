import type { InferenceMetricInput } from "@/lib/types";

/**
 * R5 · ML leak-onset features.
 *
 * Five temporal features, deliberately small and interpretable. They are
 * computed identically at training time (over the Data_Pack history) and at
 * inference time (from the R1 temporal assessment), so the model can never
 * see information that was not available when it was trained.
 */

export const R5_FEATURE_NAMES = [
  "nfUpliftPct",
  "madZ",
  "cusum",
  "lossWideningPct",
  "meteredUpliftPct",
] as const;

export type R5FeatureName = (typeof R5_FEATURE_NAMES)[number];

export interface RiskFeatureVector {
  nfUpliftPct: number;
  madZ: number;
  cusum: number;
  lossWideningPct: number;
  meteredUpliftPct: number;
}

export function toFeatureArray(v: RiskFeatureVector): number[] {
  return R5_FEATURE_NAMES.map((name) => v[name]);
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(max, Math.max(min, value));
}

function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? 0;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

function apparentLoss(m: InferenceMetricInput): number | null {
  return m.inflowKl == null ? null : m.inflowKl - m.meteredConsumptionKl;
}

const MIN_BASELINE_DAYS = 7;

/**
 * Extract the feature vector for `history[index]`, using up to 28 prior days
 * as the baseline window. Returns null when the series is too short.
 */
export function extractRiskFeatures(
  history: InferenceMetricInput[],
  index: number,
): RiskFeatureVector | null {
  if (index < MIN_BASELINE_DAYS || index >= history.length) return null;
  const latest = history[index];
  if (!latest) return null;

  const window = history.slice(Math.max(0, index - 28), index);
  if (window.length < MIN_BASELINE_DAYS) return null;

  const nfValues = window.map((m) => m.nightFlowKlH);
  const med = medianOf(nfValues);
  const mad = Math.max(0.35, medianOf(nfValues.map((v) => Math.abs(v - med))) * 1.4826);

  const nfUpliftPct = clamp(((latest.nightFlowKlH - med) / Math.max(0.01, med)) * 100, -80, 300);
  const madZ = clamp((latest.nightFlowKlH - med) / mad, -10, 40);

  const cusumWindow = history.slice(Math.max(0, index - 5), index + 1);
  const cusum = clamp(
    cusumWindow.reduce((acc, m) => acc + Math.max(0, (m.nightFlowKlH - med) / mad), 0),
    0,
    80,
  );

  const losses = window
    .map(apparentLoss)
    .filter((value): value is number => value !== null);
  const medLoss = medianOf(losses);
  const latestLoss = apparentLoss(latest);
  const lossWideningPct =
    latestLoss !== null && medLoss > 1 ? clamp(((latestLoss / medLoss) - 1) * 100, -150, 500) : 0;

  const medMetered = medianOf(window.map((m) => m.meteredConsumptionKl));
  const meteredUpliftPct = clamp(
    ((latest.meteredConsumptionKl - medMetered) / Math.max(0.01, medMetered)) * 100,
    -80,
    300,
  );

  return { nfUpliftPct, madZ, cusum, lossWideningPct, meteredUpliftPct };
}
