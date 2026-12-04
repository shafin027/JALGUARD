import { R5_FEATURE_NAMES } from "./r5-features";

/** Dependency-free logistic-regression helpers shared by train + eval CLIs. */

export function sigmoid(x: number): number {
  if (x >= 0) return 1 / (1 + Math.exp(-x));
  const z = Math.exp(x);
  return z / (1 + z);
}

export interface TrainingResult {
  weights: number[];
  bias: number;
}

export function trainLogistic(
  trainX: number[][],
  trainY: number[],
  epochs = 800,
  lr = 0.15,
  l2 = 1e-3,
): TrainingResult {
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

export function predictProbability(x: number[], weights: number[], bias: number): number {
  let logit = bias;
  for (let j = 0; j < R5_FEATURE_NAMES.length; j += 1) logit += (weights[j] ?? 0) * (x[j] ?? 0);
  return sigmoid(logit);
}

export function standardizeParams(trainX: number[][]): { means: number[]; stds: number[] } {
  const dim = R5_FEATURE_NAMES.length;
  const means: number[] = [];
  const stds: number[] = [];
  for (let j = 0; j < dim; j += 1) {
    const values = trainX.map((x) => x[j] ?? 0);
    const mean = values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
    const variance =
      values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / Math.max(1, values.length);
    means.push(mean);
    stds.push(Math.max(1e-6, Math.sqrt(variance)));
  }
  return { means, stds };
}

export function normalizeVector(x: number[], means: number[], stds: number[]): number[] {
  return x.map((v, j) => (v - (means[j] ?? 0)) / (stds[j] ?? 1));
}

export interface BinaryMetrics {
  n: number;
  accuracy: number;
  precision: number;
  recall: number;
  f1: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  auc: number;
  brier: number;
}

export function computeMetrics(
  predictions: Array<{ probability: number; label: 0 | 1 }>,
): BinaryMetrics {
  let tp = 0,
    fp = 0,
    tn = 0,
    fn = 0;
  let brierSum = 0;
  for (const p of predictions) {
    const predicted = p.probability >= 0.5 ? 1 : 0;
    if (predicted === 1 && p.label === 1) tp += 1;
    else if (predicted === 1) fp += 1;
    else if (p.label === 0) tn += 1;
    else fn += 1;
    brierSum += (p.probability - p.label) ** 2;
  }
  const accuracy = (tp + tn) / Math.max(1, predictions.length);
  const precision = tp / Math.max(1, tp + fp);
  const recall = tp / Math.max(1, tp + fn);
  const f1 = (2 * precision * recall) / Math.max(1e-9, precision + recall);

  // Rank-based AUC (ties count as half).
  const pos = predictions.filter((p) => p.label === 1).map((p) => p.probability);
  const neg = predictions.filter((p) => p.label === 0).map((p) => p.probability);
  let auc = 0.5;
  if (pos.length > 0 && neg.length > 0) {
    let wins = 0;
    for (const pp of pos) {
      for (const nn of neg) {
        if (pp > nn) wins += 1;
        else if (pp === nn) wins += 0.5;
      }
    }
    auc = wins / (pos.length * neg.length);
  }

  return {
    n: predictions.length,
    accuracy: round(accuracy),
    precision: round(precision),
    recall: round(recall),
    f1: round(f1),
    tp,
    fp,
    tn,
    fn,
    auc: round(auc),
    brier: round(brierSum / Math.max(1, predictions.length)),
  };
}

export function round(value: number, digits = 4): number {
  return Number(value.toFixed(digits));
}
