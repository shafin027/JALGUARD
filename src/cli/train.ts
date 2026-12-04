/**
 * R5 trainer — deterministic, dependency-free logistic regression.
 *
 *   npm run train
 *
 * Data: the Data_Pack 56-day generated history + original sample rows
 * (scenario/holdout rows are NEVER used for training). Labels come from
 * organizer `ground_truth_tag` values on the real rows; synthetic begins are
 * added only as *augmentation* — a seeded multiplicative night-flow onset
 * (12–60%) injected into clean generated days so the model can learn the
 * shape of an onset. Test metrics are computed on a seeded 20% holdout of
 * this synthetic dataset: they demonstrate the training pipeline and the
 * committed artifact, not field accuracy (see docs/MODEL_CARD.md).
 */

import fs from "node:fs";
import path from "node:path";
import { buildBaselineBundle } from "../server/replay/scenarios";
import {
  extractRiskFeatures,
  R5_FEATURE_NAMES,
  toFeatureArray,
  type RiskFeatureVector,
} from "../server/intel/r5-features";
import type { DmaMetricRecord, InferenceMetricInput } from "../lib/types";

const SEED = 20261204;
const AUGMENT_RATE = 0.25;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(SEED);

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j] as T;
    arr[j] = tmp as T;
  }
  return arr;
}

function sigmoid(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const z = Math.exp(x);
  return z / (1 + z);
}

interface Sample {
  x: number[];
  y: 0 | 1;
}

/**
 * Measurement-noise augmentation: real telemetry is not clean. Applying it to
 * both classes stops the model from relying on synthetic separability (a
 * perfect-score giveaway) and keeps the reported test metrics honest.
 */
function jitter(features: RiskFeatureVector): number[] {
  const base = toFeatureArray(features);
  return base.map((value, j) => {
    if (j === 4) {
      // meteredUpliftPct is a demand signal — smaller relative noise.
      return Number((value * (1 + (rand() - 0.5) * 0.04)).toFixed(3));
    }
    return Number((value * (1 + (rand() - 0.5) * 0.12)).toFixed(3));
  });
}

function buildDataset(): { samples: Sample[]; positives: number; negatives: number; days: number } {
  const bundle = buildBaselineBundle();
  const byDma = new Map<string, DmaMetricRecord[]>();
  for (const metric of bundle.metrics) {
    if (metric.source !== "baseline" && metric.source !== "generated") continue;
    const list = byDma.get(metric.dmaId) ?? [];
    list.push(metric);
    byDma.set(metric.dmaId, list);
  }

  const samples: Sample[] = [];
  let positives = 0;
  let negatives = 0;
  let days = 0;

  for (const series of byDma.values()) {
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

      samples.push({ x: jitter(features), y: label });
      if (label === 1) positives += 1;
      else negatives += 1;

      // Augment clean days with a seeded synthetic onset (8–25% uplift).
      if (!tagged && row.groundTruthTag === null && rand() < AUGMENT_RATE) {
        const uplift = 0.08 + rand() * 0.17;
        const clone = safe.map((m) => ({ ...m }));
        const injected = clone[i];
        if (!injected) continue;
        const nfBefore = injected.nightFlowKlH;
        const nfAfter = Number((nfBefore * (1 + uplift)).toFixed(3));
        injected.nightFlowKlH = nfAfter;
        // A real leak raises daily inflow too (night flow is part of it) while
        // metered consumption does not follow — so apparent loss widens.
        if (injected.inflowKl !== null) {
          injected.inflowKl = Number((injected.inflowKl + (nfAfter - nfBefore) * 24).toFixed(3));
        }
        const augmented = extractRiskFeatures(clone, i);
        if (!augmented) continue;
        samples.push({ x: jitter(augmented), y: 1 });
        positives += 1;
      }
    }
  }

  return { samples, positives, negatives, days };
}

function trainLogistic(
  trainX: number[][],
  trainY: number[],
  epochs: number,
  lr: number,
  l2: number,
): { weights: number[]; bias: number } {
  const dim = R5_FEATURE_NAMES.length;
  const weights = new Array<number>(dim).fill(0);
  let bias = 0;

  for (let epoch = 0; epoch < epochs; epoch += 1) {
    const gradW = new Array<number>(dim).fill(0);
    let gradB = 0;

    for (let n = 0; n < trainX.length; n += 1) {
      const x = trainX[n];
      const y = trainY[n];
      if (!x || y === undefined) continue;
      let logit = bias;
      for (let j = 0; j < dim; j += 1) logit += (weights[j] ?? 0) * (x[j] ?? 0);
      const error = sigmoid(logit) - y;
      for (let j = 0; j < dim; j += 1) gradW[j] = (gradW[j] ?? 0) + error * (x[j] ?? 0);
      gradB += error;
    }

    const scale = 1 / Math.max(1, trainX.length);
    for (let j = 0; j < dim; j += 1) {
      weights[j] = (weights[j] ?? 0) - lr * ((gradW[j] ?? 0) * scale + l2 * (weights[j] ?? 0));
    }
    bias -= lr * gradB * scale;
  }

  return { weights, bias };
}

function main(): void {
  const { samples, positives, negatives, days } = buildDataset();
  const shuffled = shuffle(samples);
  const splitAt = Math.floor(shuffled.length * 0.8);
  const trainSet = shuffled.slice(0, splitAt);
  const testSet = shuffled.slice(splitAt);

  const dim = R5_FEATURE_NAMES.length;
  const means = new Array<number>(dim).fill(0);
  const stds = new Array<number>(dim).fill(1);
  for (let j = 0; j < dim; j += 1) {
    const values = trainSet.map((s) => s.x[j] ?? 0);
    const mean = values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
    const variance =
      values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / Math.max(1, values.length);
    means[j] = Number(mean.toFixed(6));
    stds[j] = Number(Math.max(1e-6, Math.sqrt(variance)).toFixed(6));
  }

  const normalize = (x: number[]): number[] =>
    x.map((value, j) => ((value - (means[j] ?? 0)) / (stds[j] ?? 1)) as number);

  const trainX = trainSet.map((s) => normalize(s.x));
  const trainY = trainSet.map((s) => s.y);
  const { weights, bias } = trainLogistic(trainX, trainY, 800, 0.15, 1e-3);

  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  for (const sample of testSet) {
    const vector = normalize(sample.x);
    let logit = bias;
    for (let j = 0; j < dim; j += 1) logit += (weights[j] ?? 0) * (vector[j] ?? 0);
    const predicted = sigmoid(logit) >= 0.5 ? 1 : 0;
    if (predicted === 1 && sample.y === 1) tp += 1;
    else if (predicted === 1 && sample.y === 0) fp += 1;
    else if (predicted === 0 && sample.y === 0) tn += 1;
    else fn += 1;
  }

  const accuracy = (tp + tn) / Math.max(1, testSet.length);
  const precision = tp / Math.max(1, tp + fp);
  const recall = tp / Math.max(1, tp + fn);
  const f1 = (2 * precision * recall) / Math.max(1e-9, precision + recall);

  const model = {
    version: "r5-logreg-v1",
    features: [...R5_FEATURE_NAMES],
    means,
    stds,
    weights: weights.map((w) => Number(w.toFixed(6))),
    bias: Number(bias.toFixed(6)),
    threshold: 0.5,
    trainedAt: new Date().toISOString(),
    dataset: {
      description:
        "Data_Pack generated 56-day history + original sample rows; positives = organizer physical_leak_onset tags + seeded synthetic onset augmentation (12-60% multiplicative night flow, 25% of clean days)",
      days,
      positives,
      negatives,
      seed: SEED,
    },
    testMetrics: {
      n: testSet.length,
      accuracy: Number(accuracy.toFixed(4)),
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4)),
      tp,
      fp,
      tn,
      fn,
    },
  };

  const out = path.resolve(process.cwd(), "src/lib/risk-model.json");
  fs.writeFileSync(out, `${JSON.stringify(model, null, 2)}\n`, "utf8");

  console.log("R5 logistic regression trained");
  console.log(`  days=${days} positives=${positives} negatives=${negatives}`);
  console.log(`  train=${trainSet.length} test=${testSet.length}`);
  console.log(
    `  test accuracy=${accuracy.toFixed(3)} precision=${precision.toFixed(3)} recall=${recall.toFixed(3)} f1=${f1.toFixed(3)}`,
  );
  console.log(`  weights=${model.weights.join(", ")} bias=${model.bias}`);
  console.log(`  wrote ${out}`);
}

main();
