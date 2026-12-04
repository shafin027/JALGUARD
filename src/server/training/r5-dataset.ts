import type { DmaMetricRecord, InferenceMetricInput } from "@/lib/types";
import {
  extractRiskFeatures,
  toFeatureArray,
  type RiskFeatureVector,
} from "../intel/r5-features";
import { buildBaselineBundle } from "../replay/scenarios";

/**
 * Shared R5 training dataset builder.
 *
 * Used by the trainer (`npm run train`) and the evaluation harness
 * (`npm run eval:ml`). Samples carry their DMA so evaluation can do
 * leave-one-DMA-out; labels come from organizer tags + seeded onset
 * augmentation (physically consistent: inflow rises with night flow).
 */

export interface R5Sample {
  x: number[];
  y: 0 | 1;
  dmaId: string;
  ts: string;
  synthetic: boolean;
}

export interface R5Dataset {
  samples: R5Sample[];
  positives: number;
  negatives: number;
  days: number;
  seed: number;
}

export const AUGMENT_RATE = 0.25;

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function jitterFeatures(features: RiskFeatureVector, rand: () => number): number[] {
  const base = toFeatureArray(features);
  return base.map((value, j) => {
    const spread = j === 4 ? 0.04 : 0.12;
    return Number((value * (1 + (rand() - 0.5) * spread)).toFixed(3));
  });
}

export function buildR5Dataset(seed = 20261204): R5Dataset {
  const rand = mulberry32(seed);
  const bundle = buildBaselineBundle();
  const byDma = new Map<string, DmaMetricRecord[]>();

  for (const metric of bundle.metrics) {
    if (metric.source !== "baseline" && metric.source !== "generated") continue;
    const list = byDma.get(metric.dmaId) ?? [];
    list.push(metric);
    byDma.set(metric.dmaId, list);
  }

  const samples: R5Sample[] = [];
  let positives = 0;
  let negatives = 0;
  let days = 0;

  for (const [dmaId, series] of byDma) {
    const sorted = [...series].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    const safe = sorted as InferenceMetricInput[];

    for (let i = 7; i < safe.length; i += 1) {
      const row = sorted[i];
      if (!row) continue;
      const features = extractRiskFeatures(safe, i);
      if (!features) continue;

      const tagged = row.groundTruthTag === "physical_leak_onset";
      const label: 0 | 1 = tagged ? 1 : 0;
      days += 1;

      samples.push({
        x: jitterFeatures(features, rand),
        y: label,
        dmaId,
        ts: row.ts,
        synthetic: false,
      });
      if (label === 1) positives += 1;
      else negatives += 1;

      if (!tagged && row.groundTruthTag === null && rand() < AUGMENT_RATE) {
        const uplift = 0.08 + rand() * 0.17;
        const clone = safe.map((m) => ({ ...m }));
        const injected = clone[i];
        if (!injected) continue;
        const nfBefore = injected.nightFlowKlH;
        const nfAfter = Number((nfBefore * (1 + uplift)).toFixed(3));
        injected.nightFlowKlH = nfAfter;
        if (injected.inflowKl !== null) {
          injected.inflowKl = Number((injected.inflowKl + (nfAfter - nfBefore) * 24).toFixed(3));
        }
        const augmented = extractRiskFeatures(clone, i);
        if (!augmented) continue;
        samples.push({
          x: jitterFeatures(augmented, rand),
          y: 1,
          dmaId,
          ts: row.ts,
          synthetic: true,
        });
        positives += 1;
      }
    }
  }

  return { samples, positives, negatives, days, seed };
}

export function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  const rand = mulberry32(seed);
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j] as T;
    arr[j] = tmp as T;
  }
  return arr;
}
