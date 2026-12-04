import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { loadBaselineFromDataPack } from "@/server/ingest/loader";
import { computeQueueAndFusion, stripGroundTruthTags } from "@/server/intel/engine";

describe("ground_truth_tag isolation", () => {
  it("contains zero references to groundTruthTag/ground_truth_tag in role/fusion/ranker modules", () => {
    const intelDir = path.join(process.cwd(), "src", "server", "intel");
    const files = fs.readdirSync(intelDir).filter((f) => f.endsWith(".ts") && f !== "engine.ts");
    for (const file of files) {
      const content = fs.readFileSync(path.join(intelDir, file), "utf8");
      expect(content).not.toMatch(/groundTruthTag|ground_truth_tag/);
    }
  });

  it("strips groundTruthTag and produces identical rankings regardless of tag values", () => {
    const base = loadBaselineFromDataPack();
    const stripped = stripGroundTruthTags(base.metrics);
    expect(stripped.every((row) => !("groundTruthTag" in row))).toBe(true);

    const poisonedMetrics = base.metrics.map((m) => ({
      ...m,
      groundTruthTag: m.dmaId === "DMA-UTT-011" ? "physical_leak_onset" : "ok",
    }));

    const outA = computeQueueAndFusion({
      dmas: base.dmas,
      crews: base.crews,
      criticalSites: base.criticalSites,
      pressureEvents: base.pressureEvents,
      metrics: base.metrics,
      overlays: [],
      reports: base.reports,
      workOrders: base.workOrders,
      modelDisabled: false,
      nowIso: "2025-12-01T18:00:00Z",
    });

    const outB = computeQueueAndFusion({
      dmas: base.dmas,
      crews: base.crews,
      criticalSites: base.criticalSites,
      pressureEvents: base.pressureEvents,
      metrics: poisonedMetrics,
      overlays: [],
      reports: base.reports,
      workOrders: base.workOrders,
      modelDisabled: false,
      nowIso: "2025-12-01T18:00:00Z",
    });

    expect(outA.queue).toEqual(outB.queue);
  });
});
