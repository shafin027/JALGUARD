import {
  citizenReportIngestSchema,
  crewIngestSchema,
  criticalSiteIngestSchema,
  dmaMasterSchema,
  dmaMetricIngestSchema,
  landmarkGazetteerIngestSchema,
  pressureEventIngestSchema,
  workOrderIngestSchema,
} from "@/lib/schemas";
import type {
  CitizenReport,
  Crew,
  CriticalSite,
  DmaBoundaryFeature,
  DmaMaster,
  DmaMetricRecord,
  IngestReject,
  LandmarkEntry,
  MetricSource,
  PressureEvent,
  WorkOrder,
} from "@/lib/types";
import { parseCsvRecords, readDataPackFile } from "./csv";
import { generateExtendedHistory } from "./history-generator";
import {
  deduplicateReports,
  detectAmbiguousIntent,
  detectCitizenLanguage,
  resolveReportDma,
} from "./normalize";

export function parseDmaMetricsCsv(params: {
  csvText: string;
  fileName: string;
  validDmaIds: Set<string>;
  source: MetricSource;
  nowIso?: string;
}): { accepted: DmaMetricRecord[]; rejects: IngestReject[] } {
  const { rows } = parseCsvRecords(params.csvText);
  const nowIso = params.nowIso ?? new Date().toISOString();
  const accepted: DmaMetricRecord[] = [];
  const rejects: IngestReject[] = [];

  rows.forEach((raw, idx) => {
    const rowIndex = idx + 1;
    const parsed = dmaMetricIngestSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      rejects.push({
        ts: nowIso,
        file: params.fileName,
        rowIndex,
        field: String(issue?.path[0] ?? "row"),
        reason: issue?.message || "Schema validation failed",
        raw,
      });
      return;
    }

    const d = parsed.data;
    if (!params.validDmaIds.has(d.dma_id)) {
      rejects.push({
        ts: nowIso,
        file: params.fileName,
        rowIndex,
        field: "dma_id",
        reason: `Unknown dma_id "${d.dma_id}" not present in dma_master`,
        raw,
      });
      return;
    }

    if (d.inflow_kl !== null && d.night_flow_kl_h >= d.inflow_kl / 24) {
      rejects.push({
        ts: nowIso,
        file: params.fileName,
        rowIndex,
        field: "night_flow_kl_h",
        reason: `Sanity invariant failed: night_flow_kl_h (${d.night_flow_kl_h}) >= inflow_kl / 24 (${(d.inflow_kl / 24).toFixed(2)})`,
        raw,
      });
      return;
    }

    accepted.push({
      dmaId: d.dma_id,
      ts: d.ts,
      obsTs: d.ts,
      appliedTs: d.ts,
      meteredConsumptionKl: d.metered_consumption_kl,
      nightFlowKlH: d.night_flow_kl_h,
      inflowKl: d.inflow_kl,
      dataQualityFlags: d.data_quality_flags,
      source: params.source,
      generated: false,
      groundTruthTag: d.ground_truth_tag,
    });
  });

  return { accepted, rejects };
}

export function parseCitizenReportsCsv(params: {
  csvText: string;
  fileName: string;
  dmas: DmaMaster[];
  landmarks: LandmarkEntry[];
  source: "baseline" | "scenario";
  existingReports?: CitizenReport[];
  nowIso?: string;
}): { accepted: CitizenReport[]; rejects: IngestReject[] } {
  const { rows } = parseCsvRecords(params.csvText);
  const nowIso = params.nowIso ?? new Date().toISOString();
  const rawAccepted: CitizenReport[] = [];
  const rejects: IngestReject[] = [];

  rows.forEach((raw, idx) => {
    const rowIndex = idx + 1;
    const parsed = citizenReportIngestSchema.safeParse(raw);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      rejects.push({
        ts: nowIso,
        file: params.fileName,
        rowIndex,
        field: issue?.path.join(".") || "row",
        reason: issue?.message || "Invalid citizen report row",
        raw,
      });
      return;
    }

    const d = parsed.data;
    const languageDetected = detectCitizenLanguage(d.text);
    const ambiguousIntent = detectAmbiguousIntent(d.text);
    const { dmaResolved, resolveMethod } = resolveReportDma({
      dmaIdHint: d.dma_id_hint,
      landmark: d.landmark,
      text: d.text,
      lat: d.lat,
      lon: d.lon,
      landmarks: params.landmarks,
      dmas: params.dmas,
    });

    rawAccepted.push({
      reportId: d.report_id,
      ts: d.ts,
      channel: d.channel,
      text: d.text,
      languageLabel: d.language,
      languageDetected,
      landmark: d.landmark,
      dmaIdHint: d.dma_id_hint,
      dmaResolved,
      resolveMethod,
      lat: d.lat,
      lon: d.lon,
      duplicateOf: d.duplicate_of,
      isDuplicate: Boolean(d.duplicate_of),
      dupGroup: d.duplicate_of ?? d.report_id,
      ambiguousIntent,
      source: params.source,
    });
  });

  const combined = [...(params.existingReports ?? []), ...rawAccepted];
  const dedupedAll = deduplicateReports(combined);
  const acceptedIds = new Set(rawAccepted.map((r) => r.reportId));
  return {
    accepted: dedupedAll.filter((r) => acceptedIds.has(r.reportId)),
    rejects,
  };
}

export function loadBaselineFromDataPack(): {
  dmas: DmaMaster[];
  crews: Crew[];
  criticalSites: CriticalSite[];
  landmarks: LandmarkEntry[];
  pressureEvents: PressureEvent[];
  metrics: DmaMetricRecord[];
  reports: CitizenReport[];
  workOrders: WorkOrder[];
  boundaries: DmaBoundaryFeature[];
  invalidRejects: IngestReject[];
} {
  const dmaCsv = parseCsvRecords(readDataPackFile("samples", "dma_master.csv"));
  const dmas: DmaMaster[] = dmaCsv.rows.map((row) => {
    const d = dmaMasterSchema.parse(row);
    return {
      dmaId: d.dma_id,
      name: d.name,
      zoneCode: d.zone_code,
      centroidLat: d.centroid_lat,
      centroidLon: d.centroid_lon,
      populationEst: d.population_est,
      pipeKmEst: d.pipe_km_est,
      parentDmaId: d.parent_dma_id,
    };
  });
  const validDmaIds = new Set(dmas.map((d) => d.dmaId));

  const crewsCsv = parseCsvRecords(readDataPackFile("samples", "crews.csv"));
  const crews: Crew[] = crewsCsv.rows.map((row) => {
    const c = crewIngestSchema.parse(row);
    return {
      crewId: c.crew_id,
      crewName: c.crew_name,
      crewType: c.crew_type,
      assigneeRole: c.assignee_role,
      shift: c.shift,
      shiftStart: c.shift_start,
      shiftEnd: c.shift_end,
      status: c.status,
      baseZoneCode: c.base_zone_code,
      maxJobsPerShift: c.max_jobs_per_shift,
    };
  });

  const sitesCsv = parseCsvRecords(readDataPackFile("samples", "critical_sites.csv"));
  const criticalSites: CriticalSite[] = sitesCsv.rows.map((row) => {
    const s = criticalSiteIngestSchema.parse(row);
    return {
      siteId: s.site_id,
      name: s.name,
      siteType: s.site_type,
      dmaId: s.dma_id,
      lat: s.lat,
      lon: s.lon,
    };
  });

  const lmCsv = parseCsvRecords(readDataPackFile("samples", "landmark_gazetteer.csv"));
  const landmarks: LandmarkEntry[] = lmCsv.rows.map((row) => {
    const l = landmarkGazetteerIngestSchema.parse(row);
    return {
      landmarkId: l.landmark_id,
      landmark: l.landmark,
      aliases: l.aliases,
      dmaId: l.dma_id,
      lat: l.lat,
      lon: l.lon,
    };
  });

  const peCsv = parseCsvRecords(readDataPackFile("samples", "pressure_events.csv"));
  const pressureEvents: PressureEvent[] = peCsv.rows.map((row) => {
    const p = pressureEventIngestSchema.parse(row);
    return {
      eventId: p.event_id,
      dmaId: p.dma_id,
      tsStart: p.ts_start,
      tsEnd: p.ts_end,
      severity: p.severity,
      pressureKpa: p.pressure_kpa,
      sensorId: p.sensor_id,
      feedStatus: p.feed_status,
    };
  });

  const woCsv = parseCsvRecords(readDataPackFile("samples", "work_orders.csv"));
  const workOrders: WorkOrder[] = woCsv.rows.map((row) => {
    const w = workOrderIngestSchema.parse(row);
    return {
      woId: w.wo_id,
      dmaId: w.dma_id,
      openedAt: w.opened_at,
      type: w.type,
      status: w.status,
      priorityHint: w.priority_hint,
      slaHoursRemaining: w.sla_hours_remaining,
      assigneeRole: w.assignee_role,
      closedAt: w.closed_at,
      resolutionCode: w.resolution_code,
      notes: w.notes,
    };
  });

  const baselineMetricsRes = parseDmaMetricsCsv({
    csvText: readDataPackFile("samples", "dma_metrics.csv"),
    fileName: "samples/dma_metrics.csv",
    validDmaIds,
    source: "baseline",
    nowIso: "2025-12-01T18:00:00Z",
  });

  const generatedHistory = generateExtendedHistory(baselineMetricsRes.accepted, 56, 20261204);
  const metrics = [...generatedHistory, ...baselineMetricsRes.accepted];

  const reportsRes = parseCitizenReportsCsv({
    csvText: readDataPackFile("samples", "citizen_reports.csv"),
    fileName: "samples/citizen_reports.csv",
    dmas,
    landmarks,
    source: "baseline",
    nowIso: "2025-12-01T18:00:00Z",
  });

  const invalidRes = parseDmaMetricsCsv({
    csvText: readDataPackFile("samples", "invalid_ingest.csv"),
    fileName: "samples/invalid_ingest.csv",
    validDmaIds,
    source: "baseline",
    nowIso: "2025-12-01T18:00:00Z",
  });

  const geoJson = JSON.parse(readDataPackFile("samples", "dma_boundaries.geojson")) as {
    features: DmaBoundaryFeature[];
  };

  return {
    dmas,
    crews,
    criticalSites,
    landmarks,
    pressureEvents,
    metrics,
    reports: reportsRes.accepted,
    workOrders,
    boundaries: geoJson.features,
    invalidRejects: invalidRes.rejects,
  };
}
