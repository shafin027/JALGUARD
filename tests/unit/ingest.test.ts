import { describe, expect, it } from "vitest";
import { readDataPackFile } from "@/server/ingest/csv";
import { loadBaselineFromDataPack, parseDmaMetricsCsv } from "@/server/ingest/loader";
import { detectCitizenLanguage, resolveReportDma } from "@/server/ingest/normalize";

describe("Data_Pack ingest & quirk normalization", () => {
  const baseline = loadBaselineFromDataPack();
  const validDmaIds = new Set(baseline.dmas.map((d) => d.dmaId));

  it("rejects all 6 rows of invalid_ingest.csv with explicit reasons", () => {
    const res = parseDmaMetricsCsv({
      csvText: readDataPackFile("samples", "invalid_ingest.csv"),
      fileName: "samples/invalid_ingest.csv",
      validDmaIds,
      source: "baseline",
    });

    expect(res.accepted).toHaveLength(0);
    expect(res.rejects).toHaveLength(6);
    expect(res.rejects.map((r) => r.rowIndex)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(res.rejects[0]?.field).toBe("metered_consumption_kl");
    expect(res.rejects[1]?.field).toBe("ts");
    expect(res.rejects[2]?.field).toBe("dma_id");
    expect(res.rejects[3]?.field).toBe("data_quality_flags");
    expect(res.rejects[4]?.field).toBe("metered_consumption_kl");
    expect(res.rejects[5]?.field).toBe("dma_id");
  });

  it("accepts partial records missing inflow_kl and splits pipe-separated flags", () => {
    const csv = [
      "dma_id,ts,metered_consumption_kl,night_flow_kl_h,inflow_kl,data_quality_flags,ground_truth_tag",
      "DMA-BRD-005,2025-12-02T00:00:00Z,378.0,14.2,,stale|estimated,",
    ].join("\n");

    const res = parseDmaMetricsCsv({
      csvText: csv,
      fileName: "partial_test.csv",
      validDmaIds,
      source: "holdout",
    });

    expect(res.rejects).toHaveLength(0);
    expect(res.accepted).toHaveLength(1);
    expect(res.accepted[0]?.inflowKl).toBeNull();
    expect(res.accepted[0]?.dataQualityFlags).toEqual(["stale", "estimated"]);
  });

  it("normalizes literal 'null' string in work_orders.assignee_role to real null", () => {
    const wo9100 = baseline.workOrders.find((w) => w.woId === "WO-9100");
    const wo9155 = baseline.workOrders.find((w) => w.woId === "WO-9155");
    expect(wo9100?.assigneeRole).toBeNull();
    expect(wo9155?.assigneeRole).toBeNull();
  });

  it("distrusts misleading language labels and flags ambiguous bare 'Mirpur' for review", () => {
    const rpt1010 = baseline.reports.find((r) => r.reportId === "RPT-1010");
    expect(rpt1010?.languageLabel).toBe("en");
    expect(rpt1010?.languageDetected).toBe("banglish");
    expect(detectCitizenLanguage("Mirpur 10 e shower e pani kom")).toBe("banglish");

    const ambiguous = resolveReportDma({
      dmaIdHint: null,
      landmark: "Mirpur",
      text: "Mirpur area low pressure",
      lat: null,
      lon: null,
      landmarks: baseline.landmarks,
      dmas: baseline.dmas,
    });
    expect(ambiguous).toEqual({ dmaResolved: null, resolveMethod: "review" });

    const dhanmondi = resolveReportDma({
      dmaIdHint: null,
      landmark: null,
      text: "low pressure dhanmondi",
      lat: null,
      lon: null,
      landmarks: baseline.landmarks,
      dmas: baseline.dmas,
    });
    expect(dhanmondi).toEqual({ dmaResolved: "DMA-DHN-003", resolveMethod: "gazetteer" });
  });

  it("generates 8 weeks (56 days) of generated=true baseline history per DMA without mutating originals", () => {
    const generated = baseline.metrics.filter((m) => m.generated);
    const originals = baseline.metrics.filter((m) => !m.generated);
    expect(generated).toHaveLength(8 * 56);
    expect(originals).toHaveLength(17);
  });
});
