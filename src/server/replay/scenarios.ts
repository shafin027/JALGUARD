import { pressureFeedStatusSchema, workOrderUpdateSchema } from "@/lib/schemas";
import type {
  CaseAuditEntry,
  CaseRecord,
  FeedOverlay,
  PlatformBundle,
  ScenarioId,
} from "@/lib/types";
import { readDataPackFile } from "../ingest/csv";
import {
  loadBaselineFromDataPack,
  parseCitizenReportsCsv,
  parseDmaMetricsCsv,
} from "../ingest/loader";
import { computeQueueAndFusion } from "../intel/engine";

export function buildBaselineBundle(options?: {
  modelDisabled?: boolean;
  simulateDbOutage?: boolean;
}): PlatformBundle {
  const base = loadBaselineFromDataPack();
  const modelDisabled = options?.modelDisabled ?? false;
  const simulateDbOutage = options?.simulateDbOutage ?? false;

  const { queue, fusionLog } = computeQueueAndFusion({
    dmas: base.dmas,
    crews: base.crews,
    criticalSites: base.criticalSites,
    pressureEvents: base.pressureEvents,
    metrics: base.metrics,
    overlays: [],
    reports: base.reports,
    workOrders: base.workOrders,
    modelDisabled,
    nowIso: "2025-12-01T18:00:00Z",
  });

  const gulRow = queue.find((q) => q.dmaId === "DMA-GUL-014");
  const mdpRow = queue.find((q) => q.dmaId === "DMA-MDP-007");
  const jtrRow = queue.find((q) => q.dmaId === "DMA-JTR-002");

  const cases: CaseRecord[] = [
    {
      caseId: "CASE-2025-1201-GUL-014",
      dmaId: "DMA-GUL-014",
      woId: "WO-8831",
      title: "Suspected loss — needs verification",
      status: "OPEN",
      owner: "CREW-N1",
      ownerRole: "crew_lead_night",
      confidence: gulRow?.confidence ?? 0.78,
      reviewRequired: gulRow?.reviewRequired ?? false,
      patternTags: gulRow?.patterns ?? ["physical_loss_uplift"],
      rankAtCreate: gulRow?.rank ?? 1,
      nextStep: "Acoustic verification — verify before excavation",
      resolutionCode: null,
      notes: "Linked WO-8831 open 13d · SLA 36h remaining · Clinic SITE-001 nearby",
      createdAt: "2025-12-01T17:02:00Z",
      updatedAt: "2025-12-01T17:06:00Z",
      closedAt: null,
    },
    {
      caseId: "CASE-2025-1201-MDP-007",
      dmaId: "DMA-MDP-007",
      woId: "WO-9012",
      title: "Night-flow uplift + pressure drop — needs verification",
      status: "ASSIGNED",
      owner: "CREW-D2",
      ownerRole: "zone_engineer_mirpur",
      confidence: mdpRow?.confidence ?? 0.71,
      reviewRequired: mdpRow?.reviewRequired ?? false,
      patternTags: mdpRow?.patterns ?? ["physical_loss_uplift"],
      rankAtCreate: mdpRow?.rank ?? 2,
      nextStep: "Pressure survey queued for day shift (CREW-D2 off_shift tonight)",
      resolutionCode: null,
      notes: "PE-4402 high severity (128 kPa)",
      createdAt: "2025-11-30T18:15:00Z",
      updatedAt: "2025-12-01T10:00:00Z",
      closedAt: null,
    },
    {
      caseId: "CASE-2025-1201-JTR-002",
      dmaId: "DMA-JTR-002",
      woId: "WO-9155",
      title: "Suspected leak review — unassigned",
      status: "OPEN",
      owner: null,
      ownerRole: null,
      confidence: jtrRow?.confidence ?? 0.65,
      reviewRequired: true,
      patternTags: jtrRow?.patterns ?? ["within_baseline"],
      rankAtCreate: jtrRow?.rank ?? 4,
      nextStep: "Assign analyst or audit team; verify hospital zone",
      resolutionCode: null,
      notes: "WO-9155 had literal null assignee_role normalized to NULL at ingest",
      createdAt: "2025-11-30T06:00:00Z",
      updatedAt: "2025-12-01T06:00:00Z",
      closedAt: null,
    },
  ];

  const caseAudit: CaseAuditEntry[] = [
    {
      caseId: "CASE-2025-1201-GUL-014",
      ts: "2025-12-01T17:02:00Z",
      actor: "Fusion Engine v1.0.0",
      actorRole: "analyst",
      action: "CASE_OPENED",
      notes: "Fusion emitted review_required=false, conf 0.78 — case opened by R1+R2+R3 agreement.",
      payload: { confidence: 0.78, reviewRequired: false },
    },
    {
      caseId: "CASE-2025-1201-GUL-014",
      ts: "2025-12-01T17:06:00Z",
      actor: "Ingest Pipeline",
      actorRole: "analyst",
      action: "EVIDENCE_ATTACHED",
      notes:
        "Evidence pack attached: NF uplift +18.1% · apparent-loss 35→72 kL/d · 3 citizen reports (1 dup) · WO-8831.",
      payload: { woId: "WO-8831", reportCount: 3 },
    },
    {
      caseId: "CASE-2025-1201-MDP-007",
      ts: "2025-11-30T18:15:00Z",
      actor: "Coordinator",
      actorRole: "coordinator",
      action: "ASSIGNED",
      notes: "Assigned to zone_engineer_mirpur (CREW-D2, off shift overnight).",
      payload: { owner: "CREW-D2" },
    },
  ];

  return {
    dmas: base.dmas,
    crews: base.crews,
    criticalSites: base.criticalSites,
    landmarks: base.landmarks,
    pressureEvents: base.pressureEvents,
    metrics: base.metrics,
    overlays: [],
    reports: base.reports,
    workOrders: base.workOrders,
    cases,
    caseAudit,
    queue,
    ingestRejects: base.invalidRejects,
    fusionLog,
    systemState: {
      activeScenario: "base",
      globalIngestStatus: "ok",
      modelDisabled,
      simulateDbOutage,
      lastReplayAt: "2025-12-01T18:00:00Z",
      policyVersion: "v1.0.0",
    },
    boundaries: base.boundaries,
  };
}

export function applyScenarioToBundle(
  scenario: ScenarioId,
  options?: { modelDisabled?: boolean; simulateDbOutage?: boolean },
): PlatformBundle {
  const bundle = buildBaselineBundle(options);
  if (scenario === "base") return bundle;

  const validDmaIds = new Set(bundle.dmas.map((d) => d.dmaId));
  let globalIngestStatus: PlatformBundle["systemState"]["globalIngestStatus"] = "ok";
  let overlays: FeedOverlay[] = [];

  if (scenario === "a") {
    const overlayCsv = readDataPackFile(
      "scenarios",
      "scenario_a_billing_spike",
      "dma_metrics_overlay.csv",
    );
    const res = parseDmaMetricsCsv({
      csvText: overlayCsv,
      fileName: "scenario_a_billing_spike/dma_metrics_overlay.csv",
      validDmaIds,
      source: "scenario",
      nowIso: "2025-12-02T00:05:00Z",
    });
    bundle.metrics.push(...res.accepted);
    bundle.ingestRejects.push(...res.rejects);
  } else if (scenario === "b") {
    const burstCsv = readDataPackFile(
      "scenarios",
      "scenario_b_report_flood",
      "citizen_reports_burst.csv",
    );
    const reportRes = parseCitizenReportsCsv({
      csvText: burstCsv,
      fileName: "scenario_b_report_flood/citizen_reports_burst.csv",
      dmas: bundle.dmas,
      landmarks: bundle.landmarks,
      source: "scenario",
      existingReports: bundle.reports,
      nowIso: "2025-12-01T17:19:00Z",
    });
    bundle.reports.push(...reportRes.accepted);
    bundle.ingestRejects.push(...reportRes.rejects);

    const flatMetricsCsv = readDataPackFile(
      "scenarios",
      "scenario_b_report_flood",
      "dma_metrics_overlay.csv",
    );
    const metricRes = parseDmaMetricsCsv({
      csvText: flatMetricsCsv,
      fileName: "scenario_b_report_flood/dma_metrics_overlay.csv",
      validDmaIds,
      source: "scenario",
      nowIso: "2025-12-01T18:00:00Z",
    });
    bundle.metrics.push(...metricRes.accepted);
    bundle.ingestRejects.push(...metricRes.rejects);
  } else if (scenario === "c") {
    const rawJson = JSON.parse(
      readDataPackFile("scenarios", "scenario_c_stale_pressure", "pressure_feed_status.json"),
    ) as unknown;
    const statusParsed = pressureFeedStatusSchema.parse(rawJson);
    globalIngestStatus = statusParsed.global_ingest_status;

    overlays = statusParsed.sensors.map((sensor) => {
      const overlayEntry = statusParsed.dma_metric_overlay.find((o) => o.dma_id === sensor.dma_id);
      return {
        dmaId: sensor.dma_id,
        sensorId: sensor.sensor_id,
        feedStatus: sensor.feed_status,
        lastLiveAt: sensor.last_live_at,
        appliedTs: overlayEntry?.ts ?? sensor.last_live_at,
        dataQualityFlags: overlayEntry?.data_quality_flags ?? ["ok"],
      };
    });

    // Apply flags to latest metric row while strictly retaining original values and obsTs!
    for (const overlay of overlays) {
      if (overlay.dataQualityFlags.includes("ok")) continue;
      const dmaRows = bundle.metrics
        .filter((m) => m.dmaId === overlay.dmaId)
        .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
      const lastRow = dmaRows[dmaRows.length - 1];
      if (lastRow) {
        lastRow.appliedTs = overlay.appliedTs;
        lastRow.dataQualityFlags = Array.from(
          new Set([...lastRow.dataQualityFlags, ...overlay.dataQualityFlags]),
        );
      }
    }
  } else if (scenario === "d") {
    const stressCsv = readDataPackFile(
      "scenarios",
      "scenario_d_combined_stress",
      "dma_metrics_overlay.csv",
    );
    const res = parseDmaMetricsCsv({
      csvText: stressCsv,
      fileName: "scenario_d_combined_stress/dma_metrics_overlay.csv",
      validDmaIds,
      source: "scenario",
      nowIso: "2025-12-03T06:00:00Z",
    });
    bundle.metrics.push(...res.accepted);
    bundle.ingestRejects.push(...res.rejects);
  } else if (scenario === "e") {
    const rawUpdate = JSON.parse(
      readDataPackFile("scenarios", "scenario_e_case_closure", "work_order_update.json"),
    ) as unknown;
    const update = workOrderUpdateSchema.parse(rawUpdate);
    const wo = bundle.workOrders.find((w) => w.woId === update.wo_id);
    if (wo) {
      // Preserve assigneeRole strictly!
      wo.status = update.status;
      wo.closedAt = update.closed_at;
      wo.resolutionCode = update.resolution_code;
      wo.notes = update.notes;
    }

    const caseItem = bundle.cases.find((c) => c.woId === update.wo_id);
    if (caseItem) {
      caseItem.status = "CLOSED";
      caseItem.closedAt = update.closed_at;
      caseItem.updatedAt = update.closed_at ?? "2025-12-01T20:15:00Z";
      caseItem.resolutionCode = update.resolution_code;
      caseItem.notes = update.notes;
      caseItem.nextStep = "Closed after field verification; post-repair monitoring";
      bundle.caseAudit.unshift({
        caseId: caseItem.caseId,
        ts: update.closed_at ?? "2025-12-01T20:15:00Z",
        actor: caseItem.owner ?? "crew_lead_night",
        actorRole: "crew",
        action: "CLOSED",
        notes: `${update.resolution_code ?? "closed"}: ${update.notes ?? ""} (owner preserved: ${caseItem.ownerRole ?? "crew_lead_night"})`,
        payload: {
          woId: update.wo_id,
          resolutionCode: update.resolution_code,
          preservedOwnerRole: wo?.assigneeRole ?? caseItem.ownerRole,
        },
      });
    }

    const normCsv = readDataPackFile(
      "scenarios",
      "scenario_e_case_closure",
      "dma_metrics_normalize.csv",
    );
    const res = parseDmaMetricsCsv({
      csvText: normCsv,
      fileName: "scenario_e_case_closure/dma_metrics_normalize.csv",
      validDmaIds,
      source: "scenario",
      nowIso: "2025-12-02T00:10:00Z",
    });
    bundle.metrics.push(...res.accepted);
    bundle.ingestRejects.push(...res.rejects);
  }

  const { queue, fusionLog } = computeQueueAndFusion({
    dmas: bundle.dmas,
    crews: bundle.crews,
    criticalSites: bundle.criticalSites,
    pressureEvents: bundle.pressureEvents,
    metrics: bundle.metrics,
    overlays,
    reports: bundle.reports,
    workOrders: bundle.workOrders,
    activeCases: bundle.cases,
    modelDisabled: bundle.systemState.modelDisabled,
    nowIso: new Date().toISOString(),
  });

  // Keep case confidence & reviewRequired synchronized with recomputed queue
  for (const c of bundle.cases) {
    const q = queue.find((item) => item.dmaId === c.dmaId);
    if (q) {
      c.confidence = q.confidence;
      c.reviewRequired = q.reviewRequired;
    }
  }

  bundle.overlays = overlays;
  bundle.queue = queue;
  bundle.fusionLog = fusionLog;
  bundle.systemState.activeScenario = scenario;
  bundle.systemState.globalIngestStatus = globalIngestStatus;
  bundle.systemState.lastReplayAt = new Date().toISOString();

  return bundle;
}

/**
 * Offline holdout self-test using `Data_Pack/samples/holdout_injection.csv`.
 * Runs in an isolated snapshot and NEVER mutates production queue state.
 */
export function runHoldoutSelfTest(): {
  results: Array<{
    dmaId: string;
    nightFlowKlH: number;
    baselineNightFlow: number;
    upliftPct: number;
    inflowMissing: boolean;
    flaggedSuspectedLoss: boolean;
    confidence: number;
    expectedTag: string | null;
    passed: boolean;
  }>;
  allPassed: boolean;
} {
  const bundle = buildBaselineBundle();
  const validDmaIds = new Set(bundle.dmas.map((d) => d.dmaId));
  const holdoutCsv = readDataPackFile("samples", "holdout_injection.csv");

  // Holdout CSV only supplies dma_id, ts, night_flow_kl_h, ground_truth_tag, notes_for_team_validation.
  // Supply required metered_consumption_kl from baseline last known and leave inflow_kl missing (partial record).
  const lines = holdoutCsv.trim().split(/\r?\n/);
  const header =
    "dma_id,ts,metered_consumption_kl,night_flow_kl_h,inflow_kl,data_quality_flags,ground_truth_tag";
  const synthesizedRows: string[] = [header];

  for (let i = 1; i < lines.length; i++) {
    const parts = (lines[i] ?? "").split(",");
    const dmaId = parts[0]?.trim() ?? "";
    const ts = parts[1]?.trim() ?? "";
    const nf = parts[2]?.trim() ?? "";
    const gt = parts[3]?.trim() ?? "";
    const lastDmaRow = bundle.metrics
      .filter((m) => m.dmaId === dmaId)
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))
      .pop();
    const metered = lastDmaRow ? String(lastDmaRow.meteredConsumptionKl) : "380.0";
    synthesizedRows.push(`${dmaId},${ts},${metered},${nf},,ok,${gt}`);
  }

  const parsed = parseDmaMetricsCsv({
    csvText: synthesizedRows.join("\n"),
    fileName: "samples/holdout_injection.csv",
    validDmaIds,
    source: "holdout",
    nowIso: "2025-12-02T00:00:00Z",
  });

  const testMetrics = [...bundle.metrics, ...parsed.accepted];
  const { queue } = computeQueueAndFusion({
    dmas: bundle.dmas,
    crews: bundle.crews,
    criticalSites: bundle.criticalSites,
    pressureEvents: bundle.pressureEvents,
    metrics: testMetrics,
    overlays: [],
    reports: bundle.reports,
    workOrders: bundle.workOrders,
    modelDisabled: false,
    nowIso: "2025-12-02T00:00:00Z",
  });

  const results = parsed.accepted.map((row) => {
    const q = queue.find((item) => item.dmaId === row.dmaId);
    const baseline = bundle.metrics
      .filter((m) => m.dmaId === row.dmaId && m.source === "baseline")
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts))[0];
    const baseNf = baseline?.nightFlowKlH ?? row.nightFlowKlH;
    const upliftPct = Number((((row.nightFlowKlH - baseNf) / baseNf) * 100).toFixed(1));
    const flagged = Boolean(q?.patterns.includes("physical_loss_uplift"));
    const expectedLeak = row.groundTruthTag === "physical_leak_onset";
    return {
      dmaId: row.dmaId,
      nightFlowKlH: row.nightFlowKlH,
      baselineNightFlow: baseNf,
      upliftPct,
      inflowMissing: row.inflowKl === null,
      flaggedSuspectedLoss: flagged,
      confidence: q?.confidence ?? 0,
      expectedTag: row.groundTruthTag,
      passed: flagged === expectedLeak && row.inflowKl === null,
    };
  });

  return {
    results,
    allPassed: results.length === 2 && results.every((r) => r.passed),
  };
}
