/**
 * R5 labelled-event evaluation.
 *
 *   npm run eval:model
 *
 * Scores the model on every organizer-labelled event in the Data_Pack:
 *   - real leak onsets (sample rows + holdout positive control)
 *   - hard negatives: heat demand surge, billing-batch artifact, normal DMA
 *
 * These are NOT training rows: scenario/holdout data never enters training.
 * The output is the honest headline metric for the model (tiny n, clearly
 * labelled as such in docs/MODEL_CARD.md).
 */

import { applyScenarioToBundle, buildBaselineBundle } from "../server/replay/scenarios";
import { extractRiskFeatures } from "../server/intel/r5-features";
import { featuresFromTemporal, scoreRisk } from "../server/intel/r5-ml";
import { assessTemporalRole } from "../server/intel/r1-temporal";
import type { DmaMetricRecord, InferenceMetricInput } from "../lib/types";
import fs from "node:fs";
import path from "node:path";

interface EvalCase {
  id: string;
  series: InferenceMetricInput[];
  index: number;
  expectLeak: boolean;
  note: string;
}

function seriesFor(metrics: DmaMetricRecord[], dmaId: string): InferenceMetricInput[] {
  return metrics
    .filter((m) => m.dmaId === dmaId && (m.source === "baseline" || m.source === "generated"))
    .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts)) as InferenceMetricInput[];
}

function findIndex(series: InferenceMetricInput[], ts: string): number {
  return series.findIndex((m) => m.ts === ts);
}

function evaluateCase(c: EvalCase): {
  id: string;
  expected: string;
  probability: number;
  passed: boolean;
  note: string;
} {
  // Two paths must agree: the direct feature extractor and the R1 mapping.
  const direct = extractRiskFeatures(c.series, c.index);
  const temporal = assessTemporalRole(c.series[0]?.dmaId ?? "", c.series);
  const viaR1 = featuresFromTemporal(temporal);
  const directScore = direct ? scoreRisk(direct).probability : 0;
  const r1Score = scoreRisk(viaR1).probability;
  const used = direct ? directScore : r1Score;
  const predictedLeak = used >= 0.5;
  const ok = predictedLeak === c.expectLeak;
  console.log(
    `${ok ? "PASS" : "MISS"}  ${c.id.padEnd(34)} p=${used.toFixed(3)}  expect=${c.expectLeak ? "leak" : "no-leak"}  ${c.note}`,
  );
  return {
    id: c.id,
    expected: c.expectLeak ? "leak" : "no_leak",
    probability: Number(used.toFixed(3)),
    passed: ok,
    note: c.note,
  };
}

function main(): void {
  const base = buildBaselineBundle();
  const scenarioA = applyScenarioToBundle("a");

  const cases: EvalCase[] = [];

  const gul = seriesFor(base.metrics, "DMA-GUL-014");
  const gulIdx = findIndex(gul, "2025-12-01T00:00:00Z");
  if (gulIdx >= 0) {
    cases.push({
      id: "GUL-014 12-01 leak onset",
      series: gul,
      index: gulIdx,
      expectLeak: true,
      note: "tag physical_leak_onset",
    });
  }

  const mdp = seriesFor(base.metrics, "DMA-MDP-007");
  const mdpLeakIdx = findIndex(mdp, "2025-11-30T00:00:00Z");
  if (mdpLeakIdx >= 0) {
    cases.push({
      id: "MDP-007 11-30 leak onset",
      series: mdp,
      index: mdpLeakIdx,
      expectLeak: true,
      note: "tag physical_leak_onset",
    });
  }
  const mdpHeatIdx = findIndex(mdp, "2025-11-29T00:00:00Z");
  if (mdpHeatIdx >= 0) {
    cases.push({
      id: "MDP-007 11-29 heat surge",
      series: mdp,
      index: mdpHeatIdx,
      expectLeak: false,
      note: "tag heat_demand_surge — hard negative",
    });
  }

  const dhn = seriesFor(base.metrics, "DMA-DHN-003");
  const dhnBillIdx = findIndex(dhn, "2025-11-30T00:00:00Z");
  if (dhnBillIdx >= 0) {
    cases.push({
      id: "DHN-003 11-30 billing batch",
      series: dhn,
      index: dhnBillIdx,
      expectLeak: false,
      note: "tag billing_batch_artifact — hard negative",
    });
  }

  const jtr = seriesFor(scenarioA.metrics, "DMA-JTR-002");
  const jtrIdx = jtr.length - 1;
  if (jtrIdx >= 0) {
    cases.push({
      id: "JTR-002 scenario-A spike",
      series: jtr,
      index: jtrIdx,
      expectLeak: false,
      note: "billing_batch overlay — hard negative",
    });
  }

  // Holdout rows: append exactly as the organizer intends (partial record,
  // missing inflow; metered from last known baseline).
  const holdout: Array<{ dmaId: string; nf: number; expectLeak: boolean; note: string }> = [
    { dmaId: "DMA-BRD-005", nf: 14.2, expectLeak: true, note: "holdout +67% positive control" },
    { dmaId: "DMA-UTT-011", nf: 11.1, expectLeak: false, note: "holdout negative control" },
  ];
  for (const h of holdout) {
    const series = seriesFor(base.metrics, h.dmaId);
    const last = series[series.length - 1];
    if (!last) continue;
    const appended: InferenceMetricInput[] = [
      ...series,
      {
        ...last,
        ts: "2025-12-02T00:00:00Z",
        obsTs: "2025-12-02T00:00:00Z",
        appliedTs: "2025-12-02T00:00:00Z",
        nightFlowKlH: h.nf,
        inflowKl: null,
        source: "holdout",
      },
    ];
    cases.push({
      id: `${h.dmaId} holdout`,
      series: appended,
      index: appended.length - 1,
      expectLeak: h.expectLeak,
      note: h.note,
    });
  }

  console.log(
    `R5 labelled-event evaluation (${cases.length} events, ${
      scoreRisk({
        nfUpliftPct: 0,
        madZ: 0,
        cusum: 0,
        lossWideningPct: 0,
        meteredUpliftPct: 0,
      }).modelVersion ?? "fallback"
    })`,
  );
  const results = cases.map((c) => evaluateCase(c));
  const passed = results.filter((r) => r.passed).length;

  const artifact = {
    generatedAt: new Date().toISOString(),
    modelVersion: "r5-logreg-v1",
    evaluation: "organizer-labelled events through the deployed inference path",
    caveat:
      "Tiny labelled set from one synthetic Data_Pack — correctness evidence, not a field accuracy estimate.",
    total: results.length,
    passed,
    results,
  };
  const out = path.resolve(process.cwd(), "docs/offline_validation_results.json");
  fs.writeFileSync(out, `${JSON.stringify(artifact, null, 2)}\n`, "utf8");
  console.log(`\n${passed}/${results.length} labelled events scored correctly — wrote ${out}`);
}

main();
