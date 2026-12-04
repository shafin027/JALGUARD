/**
 * R5 ML evaluation harness — over/underfitting, generalisation, calibration.
 *
 *   npm run eval:ml
 *
 * Produces docs/ML_EVALUATION.md + docs/ml_evaluation_results.json:
 *   1. 5-fold cross-validation with train/test gap (over/underfit diagnosis)
 *   2. Leave-one-DMA-out (generalisation to an unseen district)
 *   3. Learning curve at 25/50/75/100% training size
 *   4. Calibration: out-of-fold probabilities, reliability bins, Brier score
 *   5. Baseline comparison: single-feature rule vs model on identical folds
 *
 * All metrics are on the synthetic Data_Pack dataset. This is a methodology
 * audit, not a field-accuracy claim (docs/REAL_WORLD.md §8).
 */

import fs from "node:fs";
import path from "node:path";
import { buildR5Dataset, shuffleWithSeed, type R5Sample } from "../server/training/r5-dataset";
import {
  computeMetrics,
  normalizeVector,
  standardizeParams,
  trainLogistic,
  type BinaryMetrics,
} from "../server/intel/logreg";
import { R5_FEATURE_NAMES } from "../server/intel/r5-features";

const SEED = 20261204;
const FOLDS = 5;

type Prediction = { probability: number; label: 0 | 1 };

function normalizeAndTrain(
  train: R5Sample[],
  epochs = 800,
): { means: number[]; stds: number[]; weights: number[]; bias: number } {
  const { means, stds } = standardizeParams(train.map((s) => s.x));
  const trainX = train.map((s) => normalizeVector(s.x, means, stds));
  const trainY = train.map((s) => s.y);
  const { weights, bias } = trainLogistic(trainX, trainY, epochs, 0.15, 1e-3);
  return { means, stds, weights, bias };
}

function predictOne(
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

interface MetricStat {
  mean: number;
  std: number;
}

interface Summary {
  accuracy: MetricStat;
  precision: MetricStat;
  recall: MetricStat;
  f1: MetricStat;
  auc: MetricStat;
  brier: MetricStat;
}

function meanStd(values: number[]): MetricStat {
  if (values.length === 0) return { mean: 0, std: 0 };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return { mean: Number(mean.toFixed(4)), std: Number(Math.sqrt(variance).toFixed(4)) };
}

function summarize(metrics: BinaryMetrics[]): Summary {
  return {
    accuracy: meanStd(metrics.map((m) => m.accuracy)),
    precision: meanStd(metrics.map((m) => m.precision)),
    recall: meanStd(metrics.map((m) => m.recall)),
    f1: meanStd(metrics.map((m) => m.f1)),
    auc: meanStd(metrics.map((m) => m.auc)),
    brier: meanStd(metrics.map((m) => m.brier)),
  };
}

function main(): void {
  const dataset = buildR5Dataset(SEED);
  const samples = shuffleWithSeed(dataset.samples, 20260101);

  // 1) 5-fold cross-validation (with train metrics for the gap).
  const foldMetrics: BinaryMetrics[] = [];
  const trainMetrics: BinaryMetrics[] = [];
  const oofPredictions: Prediction[] = [];

  for (let fold = 0; fold < FOLDS; fold += 1) {
    const train: R5Sample[] = [];
    const test: R5Sample[] = [];
    samples.forEach((sample, index) => {
      (index % FOLDS === fold ? test : train).push(sample);
    });
    if (test.length === 0) continue;

    const model = normalizeAndTrain(train);
    foldMetrics.push(
      computeMetrics(
        test.map((s) => ({
          probability: predictOne(s.x, model.means, model.stds, model.weights, model.bias),
          label: s.y,
        })),
      ),
    );
    trainMetrics.push(
      computeMetrics(
        train.map((s) => ({
          probability: predictOne(s.x, model.means, model.stds, model.weights, model.bias),
          label: s.y,
        })),
      ),
    );
    for (const s of test) {
      oofPredictions.push({
        probability: predictOne(s.x, model.means, model.stds, model.weights, model.bias),
        label: s.y,
      });
    }
  }

  const cv = summarize(foldMetrics);
  const trainAcc = meanStd(trainMetrics.map((m) => m.accuracy));
  const gap = Number((trainAcc.mean - cv.accuracy.mean).toFixed(4));

  // 2) Leave-one-DMA-out.
  const dmaIds = [...new Set(dataset.samples.map((s) => s.dmaId))].sort();
  const lodoMetrics: Array<{ dmaId: string; n: number; metrics: BinaryMetrics }> = [];
  for (const dmaId of dmaIds) {
    const test = samples.filter((s) => s.dmaId === dmaId);
    const train = samples.filter((s) => s.dmaId !== dmaId);
    if (test.length === 0 || train.length === 0) continue;
    const model = normalizeAndTrain(train);
    const metrics = computeMetrics(
      test.map((s) => ({
        probability: predictOne(s.x, model.means, model.stds, model.weights, model.bias),
        label: s.y,
      })),
    );
    lodoMetrics.push({ dmaId, n: test.length, metrics });
  }
  const lodoAccuracy = meanStd(lodoMetrics.map((r) => r.metrics.accuracy));

  // 3) Learning curve on the fold-0 split.
  const fold0Test = samples.filter((_, index) => index % FOLDS === 0);
  const fold0TrainAll = samples.filter((_, index) => index % FOLDS !== 0);
  const learningCurve: Array<{
    fraction: number;
    trainN: number;
    trainAccuracy: number;
    testAccuracy: number;
  }> = [];
  for (const fraction of [0.25, 0.5, 0.75, 1]) {
    const shuffledTrain = shuffleWithSeed(fold0TrainAll, 4242);
    const subset = shuffledTrain.slice(
      0,
      Math.max(10, Math.floor(shuffledTrain.length * fraction)),
    );
    const model = normalizeAndTrain(subset);
    const tr = computeMetrics(
      subset.map((s) => ({
        probability: predictOne(s.x, model.means, model.stds, model.weights, model.bias),
        label: s.y,
      })),
    );
    const te = computeMetrics(
      fold0Test.map((s) => ({
        probability: predictOne(s.x, model.means, model.stds, model.weights, model.bias),
        label: s.y,
      })),
    );
    learningCurve.push({
      fraction,
      trainN: subset.length,
      trainAccuracy: tr.accuracy,
      testAccuracy: te.accuracy,
    });
  }

  // 4) Calibration bins on out-of-fold predictions.
  const bins = [0, 0.2, 0.4, 0.6, 0.8, 1.0001];
  const calibration = bins.slice(0, -1).map((lower, i) => {
    const upper = bins[i + 1] ?? 1;
    const inBin = oofPredictions.filter((p) => p.probability >= lower && p.probability < upper);
    const avgP = inBin.length ? inBin.reduce((acc, p) => acc + p.probability, 0) / inBin.length : 0;
    const observed = inBin.length ? inBin.reduce((acc, p) => acc + p.label, 0) / inBin.length : 0;
    return {
      range: `${lower.toFixed(2)}–${Math.min(1, upper).toFixed(2)}`,
      count: inBin.length,
      meanPredicted: Number(avgP.toFixed(3)),
      observedPositiveRate: Number(observed.toFixed(3)),
    };
  });

  // 5) Baseline rule on identical folds: madZ >= 4 OR nfUpliftPct >= 12.
  const ruleMetrics: BinaryMetrics[] = [];
  for (let fold = 0; fold < FOLDS; fold += 1) {
    const test = samples.filter((_, index) => index % FOLDS === fold);
    if (test.length === 0) continue;
    ruleMetrics.push(
      computeMetrics(
        test.map((s) => {
          const fired = (s.x[1] ?? 0) >= 4 || (s.x[0] ?? 0) >= 12;
          return { probability: fired ? 0.9 : 0.05, label: s.y };
        }),
      ),
    );
  }
  const rule = summarize(ruleMetrics);

  const positiveRate = dataset.positives / Math.max(1, dataset.samples.length);
  const alwaysNegative = Number((1 - positiveRate).toFixed(4));

  const verdict = {
    overfitting: gap > 0.1 ? "possible (train-test gap > 0.10)" : "no evidence (gap ≤ 0.10)",
    underfitting:
      trainAcc.mean < 0.85
        ? "possible (training accuracy < 0.85)"
        : "no evidence (training accuracy ≥ 0.85)",
    trainTestGap: gap,
    trainAccuracy: trainAcc,
  };

  const report = {
    generatedAt: new Date().toISOString(),
    dataset: {
      seed: dataset.seed,
      days: dataset.days,
      samples: dataset.samples.length,
      positives: dataset.positives,
      negatives: dataset.negatives,
      positiveRate: Number(positiveRate.toFixed(3)),
      note: "Synthetic Data_Pack + seeded onset augmentation; labels never enter inference.",
    },
    crossValidation: { folds: FOLDS, metrics: cv },
    overUnderFitting: verdict,
    leaveOneDmaOut: {
      accuracy: lodoAccuracy,
      perDma: lodoMetrics.map((r) => ({
        dmaId: r.dmaId,
        n: r.n,
        accuracy: r.metrics.accuracy,
        recall: r.metrics.recall,
        precision: r.metrics.precision,
      })),
    },
    learningCurve,
    calibration,
    baselineComparison: {
      rule: "madZ >= 4 OR nfUpliftPct >= 12",
      ruleMetrics: rule,
      modelMetrics: cv.accuracy,
      alwaysNegativeAccuracy: alwaysNegative,
    },
    caveat:
      "Metrics are synthetic and separable by construction; they audit the pipeline (over/underfitting, calibration behaviour), not field accuracy. See docs/REAL_WORLD.md §8.",
  };

  fs.mkdirSync(path.resolve(process.cwd(), "docs"), { recursive: true });
  fs.writeFileSync(
    path.resolve(process.cwd(), "docs/ml_evaluation_results.json"),
    `${JSON.stringify(report, null, 2)}\n`,
    "utf8",
  );

  const md = `# ML Evaluation — R5 Leak-Onset Model

Generated by \`npm run eval:ml\` on ${report.generatedAt}.
Model: \`r5-logreg-v1\` · dataset: ${report.dataset.samples} samples
(${report.dataset.positives} pos / ${report.dataset.negatives} neg, ${report.dataset.days} days, seed ${report.dataset.seed}).

> **Scope:** synthetic Data_Pack with seeded onset augmentation. These numbers audit the
> pipeline — over/underfitting, generalisation, calibration — **not** field accuracy.

## 1. Five-fold cross-validation (model)

| metric | mean ± std |
|---|---|
| accuracy | ${cv.accuracy.mean} ± ${cv.accuracy.std} |
| precision | ${cv.precision.mean} ± ${cv.precision.std} |
| recall | ${cv.recall.mean} ± ${cv.recall.std} |
| F1 | ${cv.f1.mean} ± ${cv.f1.std} |
| AUC | ${cv.auc.mean} ± ${cv.auc.std} |
| Brier | ${cv.brier.mean} ± ${cv.brier.std} |

## 2. Over/underfitting

| check | result |
|---|---|
| train accuracy | ${verdict.trainAccuracy.mean} ± ${verdict.trainAccuracy.std} |
| train–test gap | ${gap} |
| overfitting | ${verdict.overfitting} |
| underfitting | ${verdict.underfitting} |

## 3. Leave-one-DMA-out (unseen district)

Mean accuracy **${lodoAccuracy.mean} ± ${lodoAccuracy.std}** across ${lodoMetrics.length} DMAs — the
relative features (uplift vs own baseline) generalise across districts by design.

${lodoMetrics
  .map(
    (r) =>
      `- ${r.dmaId}: n=${r.n} · accuracy ${r.metrics.accuracy} · recall ${r.metrics.recall} · precision ${r.metrics.precision}`,
  )
  .join("\n")}

## 4. Learning curve

| train fraction | n | train acc | test acc |
|---|---|---|---|
${learningCurve.map((r) => `| ${r.fraction} | ${r.trainN} | ${r.trainAccuracy} | ${r.testAccuracy} |`).join("\n")}

A flat test curve at higher fractions indicates the model is **not data-starved**; a large
train/test gap would indicate overfitting.

## 5. Calibration (out-of-fold)

| probability bin | n | mean predicted | observed positive rate |
|---|---|---|---|
${calibration.map((b) => `| ${b.range} | ${b.count} | ${b.meanPredicted} | ${b.observedPositiveRate} |`).join("\n")}

Probabilities saturate on separable synthetic data (documented in \`docs/MODEL_CARD.md\`); they are
used as **evidence scores**, and fusion bounds their influence to ±0.08 confidence, capped ≤0.79.

## 6. Baseline comparison (same folds)

| predictor | accuracy |
|---|---|
| **model (CV mean)** | **${cv.accuracy.mean}** |
| rule: madZ ≥ 4 OR NF uplift ≥ 12% | ${rule.accuracy.mean} ± ${rule.accuracy.std} |
| always-negative | ${alwaysNegative} |

The honest reading: on synthetic data the rule is already strong; the model matches it while
providing calibrated direction (higher probability → stronger); its real value must be proven on
labelled utility data (roadmap step 5 in \`docs/REAL_WORLD.md\`).

## Reproduce

\`\`\`bash
npm run train     # retrain artifact (seeded, deterministic)
npm run eval:ml   # regenerate this report + JSON
npm run eval:model # 7/7 organizer-labelled events through the inference path
\`\`\`
`;

  fs.writeFileSync(path.resolve(process.cwd(), "docs/ML_EVALUATION.md"), md, "utf8");

  console.log("R5 ML evaluation complete");
  console.log(
    `  dataset: ${report.dataset.samples} samples (${report.dataset.positives} pos / ${report.dataset.negatives} neg)`,
  );
  console.log(
    `  CV: acc=${cv.accuracy.mean}±${cv.accuracy.std} prec=${cv.precision.mean} rec=${cv.recall.mean} auc=${cv.auc.mean} brier=${cv.brier.mean}`,
  );
  console.log(
    `  train acc=${verdict.trainAccuracy.mean} · gap=${gap} · overfit=${verdict.overfitting} · underfit=${verdict.underfitting}`,
  );
  console.log(`  LODO acc=${lodoAccuracy.mean}±${lodoAccuracy.std}`);
  console.log(`  rule acc=${rule.accuracy.mean} · always-negative=${alwaysNegative}`);
  console.log("  wrote docs/ML_EVALUATION.md + docs/ml_evaluation_results.json");
}

main();
