/**
 * R5 trainer — deterministic logistic regression (CPU-trivial, reproducible).
 *
 *   npm run train
 *
 * Data: Data_Pack 56-day generated history + original sample rows (scenario /
 * holdout rows never enter training). Labels: organizer tags + seeded onset
 * augmentation. Test metrics are a held-out split of this synthetic dataset —
 * they demonstrate pipeline correctness, not field accuracy (docs/MODEL_CARD.md).
 */

import fs from "node:fs";
import path from "node:path";
import { buildR5Dataset, shuffleWithSeed } from "../server/training/r5-dataset";
import {
  computeMetrics,
  normalizeVector,
  standardizeParams,
  trainLogistic,
} from "../server/intel/logreg";
import { R5_FEATURE_NAMES } from "../server/intel/r5-features";

const SEED = 20261204;

function main(): void {
  const { samples, positives, negatives, days } = buildR5Dataset(SEED);
  const shuffled = shuffleWithSeed(samples, 99);
  const splitAt = Math.floor(shuffled.length * 0.8);
  const trainSet = shuffled.slice(0, splitAt);
  const testSet = shuffled.slice(splitAt);

  const { means, stds } = standardizeParams(trainSet.map((s) => s.x));
  const trainX = trainSet.map((s) => normalizeVector(s.x, means, stds));
  const trainY = trainSet.map((s) => s.y);
  const { weights, bias } = trainLogistic(trainX, trainY, 800, 0.15, 1e-3);

  const metrics = computeMetrics(
    testSet.map((s) => ({
      probability: predict(s.x, means, stds, weights, bias),
      label: s.y,
    })),
  );

  const model = {
    version: "r5-logreg-v1",
    features: [...R5_FEATURE_NAMES],
    means: means.map((v) => Number(v.toFixed(6))),
    stds: stds.map((v) => Number(v.toFixed(6))),
    weights: weights.map((w) => Number(w.toFixed(6))),
    bias: Number(bias.toFixed(6)),
    threshold: 0.5,
    trainedAt: new Date().toISOString(),
    dataset: {
      description:
        "Data_Pack generated 56-day history + original sample rows; positives = organizer physical_leak_onset tags + seeded synthetic onset augmentation (8-25% multiplicative night flow with matching inflow rise, 25% of clean days, feature jitter)",
      days,
      positives,
      negatives,
      seed: SEED,
    },
    testMetrics: {
      n: metrics.n,
      accuracy: metrics.accuracy,
      precision: metrics.precision,
      recall: metrics.recall,
      f1: metrics.f1,
      auc: metrics.auc,
      brier: metrics.brier,
      tp: metrics.tp,
      fp: metrics.fp,
      tn: metrics.tn,
      fn: metrics.fn,
    },
  };

  const out = path.resolve(process.cwd(), "src/lib/risk-model.json");
  fs.writeFileSync(out, `${JSON.stringify(model, null, 2)}\n`, "utf8");

  console.log("R5 logistic regression trained");
  console.log(`  days=${days} positives=${positives} negatives=${negatives}`);
  console.log(`  train=${trainSet.length} test=${testSet.length}`);
  console.log(
    `  test accuracy=${metrics.accuracy} precision=${metrics.precision} recall=${metrics.recall} f1=${metrics.f1} auc=${metrics.auc} brier=${metrics.brier}`,
  );
  console.log(`  weights=${model.weights.join(", ")} bias=${model.bias}`);
  console.log(`  wrote ${out}`);
}

function predict(
  x: number[],
  means: number[],
  stds: number[],
  weights: number[],
  bias: number,
): number {
  let logit = bias;
  const z = normalizeVector(x, means, stds);
  for (let j = 0; j < R5_FEATURE_NAMES.length; j += 1) logit += (weights[j] ?? 0) * (z[j] ?? 0);
  return logit >= 0 ? 1 / (1 + Math.exp(-logit)) : Math.exp(logit) / (1 + Math.exp(logit));
}

main();
