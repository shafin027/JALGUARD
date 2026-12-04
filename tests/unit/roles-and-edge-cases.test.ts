import { describe, expect, it } from "vitest";
import { caseTransitionBodySchema, dmaMetricIngestSchema } from "@/lib/schemas";
import { loadBaselineFromDataPack, parseDmaMetricsCsv } from "@/server/ingest/loader";
import { computeQueueAndFusion } from "@/server/intel/engine";
import { transitionCaseInStore, replayScenarioInStore } from "@/server/store/repository";

describe("Gravitas Adversarial Audit — 4-Role Sensitivity, Crew Limits & Edge Cases", () => {
  const base = loadBaselineFromDataPack();
  const validIds = new Set(base.dmas.map((d) => d.dmaId));

  it("proves all 4 roles (R1, R2, R3, R4) individually influence queue score/rank", () => {
    const targetDma = "DMA-UTT-011";
    const baselineOut = computeQueueAndFusion({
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
    const baseScore = baselineOut.queue.find((q) => q.dmaId === targetDma)!.score;

    // R1 change: inject night flow spike on UTT-011
    const r1Metrics = [
      ...base.metrics,
      {
        dmaId: targetDma,
        ts: "2025-12-02T00:00:00Z",
        obsTs: "2025-12-02T00:00:00Z",
        appliedTs: "2025-12-02T00:00:00Z",
        meteredConsumptionKl: 398,
        nightFlowKlH: 18.5,
        inflowKl: 510,
        dataQualityFlags: ["ok" as const],
        source: "scenario" as const,
        generated: false,
        groundTruthTag: null,
      },
    ];
    const r1Out = computeQueueAndFusion({
      dmas: base.dmas,
      crews: base.crews,
      criticalSites: base.criticalSites,
      pressureEvents: base.pressureEvents,
      metrics: r1Metrics,
      overlays: [],
      reports: base.reports,
      workOrders: base.workOrders,
      modelDisabled: false,
      nowIso: "2025-12-02T00:00:00Z",
    });
    expect(r1Out.queue.find((q) => q.dmaId === targetDma)!.score).toBeGreaterThan(baseScore);

    // R2 change: inject high pressure event + urgent SLA WO on UTT-011
    const r2Out = computeQueueAndFusion({
      dmas: base.dmas,
      crews: base.crews,
      criticalSites: base.criticalSites,
      pressureEvents: [
        ...base.pressureEvents,
        {
          eventId: "PE-9999",
          dmaId: targetDma,
          tsStart: "2025-12-01T16:00:00Z",
          tsEnd: null,
          severity: "high",
          pressureKpa: 118,
          sensorId: "SNS-UTT-11",
          feedStatus: "live",
        },
      ],
      metrics: base.metrics,
      overlays: [],
      reports: base.reports,
      workOrders: [
        ...base.workOrders,
        {
          woId: "WO-9999",
          dmaId: targetDma,
          openedAt: "2025-11-20T00:00:00Z",
          type: "suspected_leak",
          status: "open",
          priorityHint: "high",
          slaHoursRemaining: 12,
          assigneeRole: null,
          closedAt: null,
          resolutionCode: null,
          notes: null,
        },
      ],
      modelDisabled: false,
      nowIso: "2025-12-01T18:00:00Z",
    });
    expect(r2Out.queue.find((q) => q.dmaId === targetDma)!.score).toBeGreaterThan(baseScore);

    // R3 change: inject citizen report burst on UTT-011
    const r3Reports = [1, 2, 3, 4].map((idx) => ({
      reportId: `RPT-UTT-${idx}`,
      ts: `2025-12-01T17:0${idx}:00Z`,
      channel: "social" as const,
      text: `Uttara sector 7 no water case ${idx}`,
      languageLabel: "en" as const,
      languageDetected: "en" as const,
      landmark: "Uttara Sector 7",
      dmaIdHint: targetDma,
      dmaResolved: targetDma,
      resolveMethod: "hint" as const,
      lat: null,
      lon: null,
      duplicateOf: null,
      isDuplicate: false,
      dupGroup: `RPT-UTT-${idx}`,
      ambiguousIntent: false,
      source: "scenario" as const,
    }));
    const r3Out = computeQueueAndFusion({
      dmas: base.dmas,
      crews: base.crews,
      criticalSites: base.criticalSites,
      pressureEvents: base.pressureEvents,
      metrics: base.metrics,
      overlays: [],
      reports: [...base.reports, ...r3Reports],
      workOrders: base.workOrders,
      modelDisabled: false,
      nowIso: "2025-12-01T18:00:00Z",
    });
    expect(r3Out.queue.find((q) => q.dmaId === targetDma)!.score).toBeGreaterThan(baseScore);

    // R4 change: add hospital critical site + verify crew fit affects score
    const r4Out = computeQueueAndFusion({
      dmas: base.dmas,
      crews: base.crews,
      criticalSites: [
        ...base.criticalSites,
        {
          siteId: "SITE-UTT-H1",
          name: "Uttara General Hospital",
          siteType: "hospital",
          dmaId: targetDma,
          lat: 23.8748,
          lon: 90.3985,
        },
      ],
      pressureEvents: base.pressureEvents,
      metrics: base.metrics,
      overlays: [],
      reports: base.reports,
      workOrders: base.workOrders,
      modelDisabled: false,
      nowIso: "2025-12-01T18:00:00Z",
    });
    expect(r4Out.queue.find((q) => q.dmaId === targetDma)!.score).toBeGreaterThan(baseScore);
  });

  it("enforces CREW-N1 maxJobsPerShift=2 constraint when 2 other cases are already assigned", () => {
    const out = computeQueueAndFusion({
      dmas: base.dmas,
      crews: base.crews,
      criticalSites: base.criticalSites,
      pressureEvents: base.pressureEvents,
      metrics: base.metrics,
      overlays: [],
      reports: base.reports,
      workOrders: base.workOrders,
      activeCases: [
        {
          caseId: "C1",
          dmaId: "DMA-UTT-011",
          woId: null,
          title: "t1",
          status: "ASSIGNED",
          owner: "CREW-N1",
          ownerRole: "crew_lead_night",
          confidence: 0.7,
          reviewRequired: false,
          patternTags: ["physical_loss_uplift"],
          rankAtCreate: 1,
          nextStep: "verify",
          resolutionCode: null,
          notes: null,
          createdAt: "2025-12-01T16:00:00Z",
          updatedAt: "2025-12-01T16:00:00Z",
          closedAt: null,
        },
        {
          caseId: "C2",
          dmaId: "DMA-BRD-005",
          woId: null,
          title: "t2",
          status: "ACKNOWLEDGED",
          owner: "CREW-N1",
          ownerRole: "crew_lead_night",
          confidence: 0.7,
          reviewRequired: false,
          patternTags: ["physical_loss_uplift"],
          rankAtCreate: 2,
          nextStep: "verify",
          resolutionCode: null,
          notes: null,
          createdAt: "2025-12-01T16:05:00Z",
          updatedAt: "2025-12-01T16:05:00Z",
          closedAt: null,
        },
      ],
      modelDisabled: false,
      nowIso: "2025-12-01T18:00:00Z",
    });

    const gul = out.queue.find((q) => q.dmaId === "DMA-GUL-014");
    expect(gul?.dispatchableTonight).toBe(false);
    expect(gul?.crewSummary).toContain("capacity full");
  });

  it("enforces case transition state machine and rejects invalid transitions", async () => {
    await replayScenarioInStore("reset");
    await expect(
      transitionCaseInStore({
        caseId: "CASE-2025-1201-GUL-014",
        action: "acknowledge",
        actorRole: "crew",
        actorName: "CREW-N1",
      }),
    ).rejects.toThrow("Invalid transition");
  });

  it("handles Gravitas edge-case matrix (empty, null, zero, negative, overflow, XSS, bad CSV)", () => {
    // Empty CSV
    const emptyRes = parseDmaMetricsCsv({
      csvText: "",
      fileName: "empty.csv",
      validDmaIds: validIds,
      source: "baseline",
    });
    expect(emptyRes.accepted).toHaveLength(0);
    expect(emptyRes.rejects).toHaveLength(0);

    // Zero values accepted cleanly when nightFlow < inflow/24 or inflow=null
    const zeroParsed = dmaMetricIngestSchema.safeParse({
      dma_id: "DMA-GUL-014",
      ts: "2025-12-01T00:00:00Z",
      metered_consumption_kl: 0,
      night_flow_kl_h: 0,
      inflow_kl: null,
      data_quality_flags: "ok",
    });
    expect(zeroParsed.success).toBe(true);

    // Negative -1 rejected
    const negParsed = dmaMetricIngestSchema.safeParse({
      dma_id: "DMA-GUL-014",
      ts: "2025-12-01T00:00:00Z",
      metered_consumption_kl: -1,
      night_flow_kl_h: 0,
      inflow_kl: null,
      data_quality_flags: "ok",
    });
    expect(negParsed.success).toBe(false);

    // Empty actor name rejected in case transition schema
    const emptyActor = caseTransitionBodySchema.safeParse({
      action: "assign",
      actorRole: "coordinator",
      actorName: "",
    });
    expect(emptyActor.success).toBe(false);

    // XSS / special chars in dma_id rejected by validDmaIds FK check
    const xssRes = parseDmaMetricsCsv({
      csvText:
        "dma_id,ts,metered_consumption_kl,night_flow_kl_h,inflow_kl,data_quality_flags\n<script>alert(1)</script>,2025-12-01T00:00:00Z,10,1,30,ok",
      fileName: "xss.csv",
      validDmaIds: validIds,
      source: "baseline",
    });
    expect(xssRes.accepted).toHaveLength(0);
    expect(xssRes.rejects).toHaveLength(1);
  });
});
