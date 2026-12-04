import { asc, desc, eq } from "drizzle-orm";
import { getDb, testPostgresConnection } from "@/db";
import * as schema from "@/db/schema";
import { createAdminSupabaseClient, testSupabaseRestHealth } from "@/lib/supabase/server";
import type {
  CaseAuditEntry,
  CaseRecord,
  CaseStatus,
  DmaBoundaryFeature,
  OperatorRole,
  PlatformBundle,
  ScenarioId,
} from "@/lib/types";
import { readDataPackFile } from "../ingest/csv";
import { parseDmaMetricsCsv } from "../ingest/loader";
import { computeQueueAndFusion } from "../intel/engine";
import { logPlatformEvent } from "../observability/logger";
import {
  recordCaseTransition,
  recordComputeDurationMs,
  recordFusionDecisions,
  recordIngestRejects,
} from "../observability/metrics";
import { applyScenarioToBundle, buildBaselineBundle } from "../replay/scenarios";

export type BackendMode = "postgres" | "supabase-rest" | "degraded-memory";

export interface BackendHealth {
  backendMode: BackendMode;
  postgres: { connected: boolean; mode: "pooler" | "direct" | "none"; diagnostic: string };
  supabaseRest: {
    configured: boolean;
    reachable: boolean;
    schemaReady: boolean;
    diagnostic: string;
  };
  degradedReason: string | null;
}

const globalStore = globalThis as unknown as {
  __jalguardMemoryBundle?: PlatformBundle;
  __jalguardBoundaries?: DmaBoundaryFeature[];
};

function getBoundaries(): DmaBoundaryFeature[] {
  if (!globalStore.__jalguardBoundaries) {
    const geo = JSON.parse(readDataPackFile("samples", "dma_boundaries.geojson")) as {
      features: DmaBoundaryFeature[];
    };
    globalStore.__jalguardBoundaries = geo.features;
  }
  return globalStore.__jalguardBoundaries;
}

function getMemoryBundle(): PlatformBundle {
  if (!globalStore.__jalguardMemoryBundle) {
    globalStore.__jalguardMemoryBundle = buildBaselineBundle();
  }
  return globalStore.__jalguardMemoryBundle;
}

export async function inspectBackendHealth(forceOutage = false): Promise<BackendHealth> {
  if (forceOutage) {
    return {
      backendMode: "degraded-memory",
      postgres: {
        connected: false,
        mode: "none",
        diagnostic: "Simulated DB outage active for resilience demonstration.",
      },
      supabaseRest: {
        configured: true,
        reachable: false,
        schemaReady: false,
        diagnostic: "Bypassed during simulated DB outage.",
      },
      degradedReason: "Simulated DB outage active — serving resilient in-memory snapshot.",
    };
  }

  const [pg, rest] = await Promise.all([testPostgresConnection(), testSupabaseRestHealth()]);

  if (pg.connected) {
    return {
      backendMode: "postgres",
      postgres: pg,
      supabaseRest: rest,
      degradedReason: null,
    };
  }

  if (rest.reachable && rest.schemaReady) {
    return {
      backendMode: "supabase-rest",
      postgres: pg,
      supabaseRest: rest,
      degradedReason: null,
    };
  }

  const reason =
    rest.reachable && !rest.schemaReady
      ? "Supabase HTTPS API connected, awaiting initial SQL schema migration (supabase/migrations/0001_init.sql). Serving resilient in-memory workspace."
      : pg.diagnostic;

  return {
    backendMode: "degraded-memory",
    postgres: pg,
    supabaseRest: rest,
    degradedReason: reason,
  };
}

async function seedPostgresBundle(bundle: PlatformBundle): Promise<void> {
  const db = getDb();
  if (!db) return;

  await db.transaction(async (tx) => {
    await tx.delete(schema.caseAudit);
    await tx.delete(schema.cases);
    await tx.delete(schema.queueSnapshot);
    await tx.delete(schema.feedOverlays);
    await tx.delete(schema.fusionLog);
    await tx.delete(schema.ingestRejects);
    await tx.delete(schema.workOrders);
    await tx.delete(schema.citizenReports);
    await tx.delete(schema.dmaMetrics);
    await tx.delete(schema.pressureEvents);
    await tx.delete(schema.landmarkGazetteer);
    await tx.delete(schema.criticalSites);
    await tx.delete(schema.crews);
    await tx.delete(schema.dmaMaster);

    await tx.insert(schema.dmaMaster).values(bundle.dmas);
    await tx.insert(schema.crews).values(
      bundle.crews.map((c) => ({
        ...c,
        shiftStart: new Date(c.shiftStart),
        shiftEnd: new Date(c.shiftEnd),
      })),
    );
    await tx.insert(schema.criticalSites).values(bundle.criticalSites);
    await tx.insert(schema.landmarkGazetteer).values(bundle.landmarks);
    await tx.insert(schema.pressureEvents).values(
      bundle.pressureEvents.map((p) => ({
        ...p,
        tsStart: new Date(p.tsStart),
        tsEnd: p.tsEnd ? new Date(p.tsEnd) : null,
      })),
    );
    if (bundle.metrics.length > 0) {
      await tx.insert(schema.dmaMetrics).values(
        bundle.metrics.map((m) => ({
          dmaId: m.dmaId,
          ts: new Date(m.ts),
          obsTs: new Date(m.obsTs),
          appliedTs: new Date(m.appliedTs),
          meteredConsumptionKl: m.meteredConsumptionKl,
          nightFlowKlH: m.nightFlowKlH,
          inflowKl: m.inflowKl,
          dataQualityFlags: m.dataQualityFlags,
          source: m.source,
          generated: m.generated,
          groundTruthTag: m.groundTruthTag,
        })),
      );
    }
    if (bundle.overlays.length > 0) {
      await tx.insert(schema.feedOverlays).values(
        bundle.overlays.map((o) => ({
          ...o,
          lastLiveAt: new Date(o.lastLiveAt),
          appliedTs: new Date(o.appliedTs),
        })),
      );
    }
    if (bundle.reports.length > 0) {
      await tx
        .insert(schema.citizenReports)
        .values(bundle.reports.map((r) => ({ ...r, ts: new Date(r.ts) })));
    }
    if (bundle.workOrders.length > 0) {
      await tx.insert(schema.workOrders).values(
        bundle.workOrders.map((w) => ({
          ...w,
          openedAt: new Date(w.openedAt),
          closedAt: w.closedAt ? new Date(w.closedAt) : null,
        })),
      );
    }
    if (bundle.cases.length > 0) {
      await tx.insert(schema.cases).values(
        bundle.cases.map((c) => ({
          ...c,
          createdAt: new Date(c.createdAt),
          updatedAt: new Date(c.updatedAt),
          closedAt: c.closedAt ? new Date(c.closedAt) : null,
        })),
      );
    }
    if (bundle.caseAudit.length > 0) {
      await tx.insert(schema.caseAudit).values(
        bundle.caseAudit.map((a) => ({
          caseId: a.caseId,
          ts: new Date(a.ts),
          actor: a.actor,
          actorRole: a.actorRole,
          action: a.action,
          notes: a.notes,
          payload: a.payload,
        })),
      );
    }
    if (bundle.queue.length > 0) {
      await tx.insert(schema.queueSnapshot).values(
        bundle.queue.map((q) => ({
          ...q,
          factors: q.factors as unknown as Record<string, number>,
          roleContributions: q.roleContributions as unknown as Array<Record<string, unknown>>,
          updatedAt: new Date(q.updatedAt),
        })),
      );
    }
    if (bundle.ingestRejects.length > 0) {
      await tx.insert(schema.ingestRejects).values(
        bundle.ingestRejects.map((r) => ({
          ts: new Date(r.ts),
          file: r.file,
          rowIndex: r.rowIndex,
          reason: r.reason,
          field: r.field,
          raw: r.raw,
        })),
      );
    }
    if (bundle.fusionLog.length > 0) {
      await tx.insert(schema.fusionLog).values(
        bundle.fusionLog.map((f) => ({
          ts: new Date(f.ts),
          dmaId: f.dmaId,
          situation: f.situation,
          decision: f.decision,
          confidence: f.confidence,
          reviewRequired: f.reviewRequired,
          feedStatus: f.feedStatus,
          roleGap: f.roleGap,
          emittedBadges: f.emittedBadges,
          roleTrace: f.roleTrace,
        })),
      );
    }
    await tx
      .insert(schema.systemState)
      .values({
        key: "singleton",
        activeScenario: bundle.systemState.activeScenario,
        globalIngestStatus: bundle.systemState.globalIngestStatus,
        modelDisabled: bundle.systemState.modelDisabled,
        simulateDbOutage: bundle.systemState.simulateDbOutage,
        lastReplayAt: bundle.systemState.lastReplayAt
          ? new Date(bundle.systemState.lastReplayAt)
          : null,
        policyVersion: bundle.systemState.policyVersion,
      })
      .onConflictDoUpdate({
        target: schema.systemState.key,
        set: {
          activeScenario: bundle.systemState.activeScenario,
          globalIngestStatus: bundle.systemState.globalIngestStatus,
          modelDisabled: bundle.systemState.modelDisabled,
          simulateDbOutage: bundle.systemState.simulateDbOutage,
          lastReplayAt: bundle.systemState.lastReplayAt
            ? new Date(bundle.systemState.lastReplayAt)
            : null,
          policyVersion: bundle.systemState.policyVersion,
        },
      });
  });
}

async function seedSupabaseRestBundle(bundle: PlatformBundle): Promise<void> {
  const sb = createAdminSupabaseClient();
  if (!sb) return;

  const deleteOrder = [
    "case_audit",
    "cases",
    "queue_snapshot",
    "feed_overlays",
    "fusion_log",
    "ingest_rejects",
    "work_orders",
    "citizen_reports",
    "dma_metrics",
    "pressure_events",
    "landmark_gazetteer",
    "critical_sites",
    "crews",
    "dma_master",
  ] as const;

  for (const tbl of deleteOrder) {
    const pk =
      tbl === "dma_master" || tbl === "feed_overlays" || tbl === "queue_snapshot"
        ? "dma_id"
        : tbl === "crews"
          ? "crew_id"
          : tbl === "critical_sites"
            ? "site_id"
            : tbl === "landmark_gazetteer"
              ? "landmark_id"
              : tbl === "pressure_events"
                ? "event_id"
                : tbl === "citizen_reports"
                  ? "report_id"
                  : tbl === "work_orders"
                    ? "wo_id"
                    : tbl === "cases"
                      ? "case_id"
                      : "id";
    await sb.from(tbl).delete().not(pk, "is", null);
  }

  await sb.from("dma_master").insert(
    bundle.dmas.map((d) => ({
      dma_id: d.dmaId,
      name: d.name,
      zone_code: d.zoneCode,
      centroid_lat: d.centroidLat,
      centroid_lon: d.centroidLon,
      population_est: d.populationEst,
      pipe_km_est: d.pipeKmEst,
      parent_dma_id: d.parentDmaId,
    })),
  );
  await sb.from("crews").insert(
    bundle.crews.map((c) => ({
      crew_id: c.crewId,
      crew_name: c.crewName,
      crew_type: c.crewType,
      assignee_role: c.assigneeRole,
      shift: c.shift,
      shift_start: c.shiftStart,
      shift_end: c.shiftEnd,
      status: c.status,
      base_zone_code: c.baseZoneCode,
      max_jobs_per_shift: c.maxJobsPerShift,
    })),
  );
  await sb.from("critical_sites").insert(
    bundle.criticalSites.map((s) => ({
      site_id: s.siteId,
      name: s.name,
      site_type: s.siteType,
      dma_id: s.dmaId,
      lat: s.lat,
      lon: s.lon,
    })),
  );
  await sb.from("landmark_gazetteer").insert(
    bundle.landmarks.map((l) => ({
      landmark_id: l.landmarkId,
      landmark: l.landmark,
      aliases: l.aliases,
      dma_id: l.dmaId,
      lat: l.lat,
      lon: l.lon,
    })),
  );
  await sb.from("pressure_events").insert(
    bundle.pressureEvents.map((p) => ({
      event_id: p.eventId,
      dma_id: p.dmaId,
      ts_start: p.tsStart,
      ts_end: p.tsEnd,
      severity: p.severity,
      pressure_kpa: p.pressureKpa,
      sensor_id: p.sensorId,
      feed_status: p.feedStatus,
    })),
  );

  // Batch dma_metrics in chunks of 200
  for (let i = 0; i < bundle.metrics.length; i += 200) {
    const chunk = bundle.metrics.slice(i, i + 200).map((m) => ({
      dma_id: m.dmaId,
      ts: m.ts,
      obs_ts: m.obsTs,
      applied_ts: m.appliedTs,
      metered_consumption_kl: m.meteredConsumptionKl,
      night_flow_kl_h: m.nightFlowKlH,
      inflow_kl: m.inflowKl,
      data_quality_flags: m.dataQualityFlags,
      source: m.source,
      generated: m.generated,
      ground_truth_tag: m.groundTruthTag,
    }));
    await sb.from("dma_metrics").insert(chunk);
  }

  if (bundle.overlays.length > 0) {
    await sb.from("feed_overlays").insert(
      bundle.overlays.map((o) => ({
        dma_id: o.dmaId,
        sensor_id: o.sensorId,
        feed_status: o.feedStatus,
        last_live_at: o.lastLiveAt,
        applied_ts: o.appliedTs,
        data_quality_flags: o.dataQualityFlags,
      })),
    );
  }
  await sb.from("citizen_reports").insert(
    bundle.reports.map((r) => ({
      report_id: r.reportId,
      ts: r.ts,
      channel: r.channel,
      text: r.text,
      language_label: r.languageLabel,
      language_detected: r.languageDetected,
      landmark: r.landmark,
      dma_id_hint: r.dmaIdHint,
      dma_resolved: r.dmaResolved,
      resolve_method: r.resolveMethod,
      lat: r.lat,
      lon: r.lon,
      duplicate_of: r.duplicateOf,
      is_duplicate: r.isDuplicate,
      dup_group: r.dupGroup,
      ambiguous_intent: r.ambiguousIntent,
      source: r.source,
    })),
  );
  await sb.from("work_orders").insert(
    bundle.workOrders.map((w) => ({
      wo_id: w.woId,
      dma_id: w.dmaId,
      opened_at: w.openedAt,
      type: w.type,
      status: w.status,
      priority_hint: w.priorityHint,
      sla_hours_remaining: w.slaHoursRemaining,
      assignee_role: w.assigneeRole,
      closed_at: w.closedAt,
      resolution_code: w.resolutionCode,
      notes: w.notes,
    })),
  );
  await sb.from("cases").insert(
    bundle.cases.map((c) => ({
      case_id: c.caseId,
      dma_id: c.dmaId,
      wo_id: c.woId,
      title: c.title,
      status: c.status,
      owner: c.owner,
      owner_role: c.ownerRole,
      confidence: c.confidence,
      review_required: c.reviewRequired,
      pattern_tags: c.patternTags,
      rank_at_create: c.rankAtCreate,
      next_step: c.nextStep,
      resolution_code: c.resolutionCode,
      notes: c.notes,
      created_at: c.createdAt,
      updated_at: c.updatedAt,
      closed_at: c.closedAt,
    })),
  );
  await sb.from("case_audit").insert(
    bundle.caseAudit.map((a) => ({
      case_id: a.caseId,
      ts: a.ts,
      actor: a.actor,
      actor_role: a.actorRole,
      action: a.action,
      notes: a.notes,
      payload: a.payload,
    })),
  );
  await sb.from("queue_snapshot").insert(
    bundle.queue.map((q) => ({
      dma_id: q.dmaId,
      dma_name: q.dmaName,
      rank: q.rank,
      score: q.score,
      patterns: q.patterns,
      pattern_label: q.patternLabel,
      evidence: q.evidence,
      factors: q.factors,
      role_contributions: q.roleContributions,
      crew_summary: q.crewSummary,
      dispatchable_tonight: q.dispatchableTonight,
      confidence: q.confidence,
      confidence_tier: q.confidenceTier,
      review_required: q.reviewRequired,
      feed_status: q.feedStatus,
      frozen_at: q.frozenAt,
      role_gap: q.roleGap,
      next_step: q.nextStep,
      caveat: q.caveat,
      policy_version: q.policyVersion,
      fallback_mode: q.fallbackMode,
      updated_at: q.updatedAt,
    })),
  );
  if (bundle.ingestRejects.length > 0) {
    await sb.from("ingest_rejects").insert(
      bundle.ingestRejects.map((r) => ({
        ts: r.ts,
        file: r.file,
        row_index: r.rowIndex,
        reason: r.reason,
        field: r.field,
        raw: r.raw,
      })),
    );
  }
  if (bundle.fusionLog.length > 0) {
    await sb.from("fusion_log").insert(
      bundle.fusionLog.map((f) => ({
        ts: f.ts,
        dma_id: f.dmaId,
        situation: f.situation,
        decision: f.decision,
        confidence: f.confidence,
        review_required: f.reviewRequired,
        feed_status: f.feedStatus,
        role_gap: f.roleGap,
        emitted_badges: f.emittedBadges,
        role_trace: f.roleTrace,
      })),
    );
  }
  await sb.from("system_state").upsert({
    key: "singleton",
    active_scenario: bundle.systemState.activeScenario,
    global_ingest_status: bundle.systemState.globalIngestStatus,
    model_disabled: bundle.systemState.modelDisabled,
    simulate_db_outage: bundle.systemState.simulateDbOutage,
    last_replay_at: bundle.systemState.lastReplayAt,
    policy_version: bundle.systemState.policyVersion,
  });
}

async function readPostgresBundle(): Promise<PlatformBundle | null> {
  const db = getDb();
  if (!db) return null;

  const dmas = await db.select().from(schema.dmaMaster);
  if (dmas.length === 0) {
    const initial = buildBaselineBundle();
    await seedPostgresBundle(initial);
    return initial;
  }

  const [
    crewsRows,
    sitesRows,
    lmRows,
    peRows,
    metricRows,
    overlayRows,
    reportRows,
    woRows,
    caseRows,
    auditRows,
    queueRows,
    rejectRows,
    fusionRows,
    stateRows,
  ] = await Promise.all([
    db.select().from(schema.crews),
    db.select().from(schema.criticalSites),
    db.select().from(schema.landmarkGazetteer),
    db.select().from(schema.pressureEvents),
    db.select().from(schema.dmaMetrics).orderBy(asc(schema.dmaMetrics.ts)),
    db.select().from(schema.feedOverlays),
    db.select().from(schema.citizenReports).orderBy(asc(schema.citizenReports.ts)),
    db.select().from(schema.workOrders),
    db.select().from(schema.cases),
    db.select().from(schema.caseAudit).orderBy(desc(schema.caseAudit.ts)),
    db.select().from(schema.queueSnapshot),
    db.select().from(schema.ingestRejects).orderBy(asc(schema.ingestRejects.rowIndex)),
    db.select().from(schema.fusionLog).orderBy(desc(schema.fusionLog.ts)),
    db.select().from(schema.systemState).where(eq(schema.systemState.key, "singleton")),
  ]);

  const sys = stateRows[0];
  const sortedQueue = [...queueRows].sort((a, b) => {
    if (a.rank !== null && b.rank !== null) return a.rank - b.rank;
    if (a.rank !== null) return -1;
    if (b.rank !== null) return 1;
    return b.score - a.score;
  });

  return {
    dmas,
    crews: crewsRows.map((c) => ({
      ...c,
      crewType: c.crewType as PlatformBundle["crews"][number]["crewType"],
      shift: c.shift as "day" | "night",
      status: c.status as "available" | "busy" | "off_shift",
      shiftStart: c.shiftStart.toISOString(),
      shiftEnd: c.shiftEnd.toISOString(),
    })),
    criticalSites: sitesRows.map((s) => ({
      ...s,
      siteType: s.siteType as PlatformBundle["criticalSites"][number]["siteType"],
    })),
    landmarks: lmRows,
    pressureEvents: peRows.map((p) => ({
      ...p,
      tsStart: p.tsStart.toISOString(),
      tsEnd: p.tsEnd ? p.tsEnd.toISOString() : null,
      severity: p.severity as "low" | "medium" | "high",
      feedStatus: p.feedStatus as "live" | "stale" | "offline",
    })),
    metrics: metricRows.map((m) => ({
      id: m.id,
      dmaId: m.dmaId,
      ts: m.ts.toISOString(),
      obsTs: m.obsTs.toISOString(),
      appliedTs: m.appliedTs.toISOString(),
      meteredConsumptionKl: m.meteredConsumptionKl,
      nightFlowKlH: m.nightFlowKlH,
      inflowKl: m.inflowKl,
      dataQualityFlags: m.dataQualityFlags as PlatformBundle["metrics"][number]["dataQualityFlags"],
      source: m.source as PlatformBundle["metrics"][number]["source"],
      generated: m.generated,
      groundTruthTag: m.groundTruthTag,
    })),
    overlays: overlayRows.map((o) => ({
      ...o,
      feedStatus: o.feedStatus as "live" | "stale" | "offline",
      lastLiveAt: o.lastLiveAt.toISOString(),
      appliedTs: o.appliedTs.toISOString(),
      dataQualityFlags:
        o.dataQualityFlags as PlatformBundle["overlays"][number]["dataQualityFlags"],
    })),
    reports: reportRows.map((r) => ({
      ...r,
      ts: r.ts.toISOString(),
      channel: r.channel as PlatformBundle["reports"][number]["channel"],
      languageLabel: r.languageLabel as "bn" | "en" | "mixed",
      languageDetected: r.languageDetected as "bn" | "en" | "banglish" | "mixed",
      resolveMethod: r.resolveMethod as PlatformBundle["reports"][number]["resolveMethod"],
      source: r.source as "baseline" | "scenario",
    })),
    workOrders: woRows.map((w) => ({
      ...w,
      openedAt: w.openedAt.toISOString(),
      closedAt: w.closedAt ? w.closedAt.toISOString() : null,
      type: w.type as PlatformBundle["workOrders"][number]["type"],
      status: w.status as PlatformBundle["workOrders"][number]["status"],
      priorityHint: w.priorityHint as "low" | "medium" | "high",
    })),
    cases: caseRows.map((c) => ({
      ...c,
      status: c.status as CaseStatus,
      patternTags: c.patternTags as PlatformBundle["cases"][number]["patternTags"],
      createdAt: c.createdAt.toISOString(),
      updatedAt: c.updatedAt.toISOString(),
      closedAt: c.closedAt ? c.closedAt.toISOString() : null,
    })),
    caseAudit: auditRows.map((a) => ({
      id: a.id,
      caseId: a.caseId,
      ts: a.ts.toISOString(),
      actor: a.actor,
      actorRole: a.actorRole as OperatorRole,
      action: a.action,
      notes: a.notes,
      payload: a.payload,
    })),
    queue: sortedQueue.map((q) => ({
      dmaId: q.dmaId,
      dmaName: q.dmaName,
      rank: q.rank,
      score: q.score,
      patterns: q.patterns as PlatformBundle["queue"][number]["patterns"],
      patternLabel: q.patternLabel,
      evidence: q.evidence,
      factors: q.factors as unknown as PlatformBundle["queue"][number]["factors"],
      roleContributions:
        q.roleContributions as unknown as PlatformBundle["queue"][number]["roleContributions"],
      crewSummary: q.crewSummary,
      dispatchableTonight: q.dispatchableTonight,
      confidence: q.confidence,
      confidenceTier: q.confidenceTier as PlatformBundle["queue"][number]["confidenceTier"],
      reviewRequired: q.reviewRequired,
      feedStatus: q.feedStatus as PlatformBundle["queue"][number]["feedStatus"],
      frozenAt: q.frozenAt,
      roleGap: q.roleGap,
      nextStep: q.nextStep,
      caveat: q.caveat,
      policyVersion: q.policyVersion,
      fallbackMode: q.fallbackMode,
      updatedAt: q.updatedAt.toISOString(),
    })),
    ingestRejects: rejectRows.map((r) => ({
      id: r.id,
      ts: r.ts.toISOString(),
      file: r.file,
      rowIndex: r.rowIndex,
      reason: r.reason,
      field: r.field,
      raw: r.raw,
    })),
    fusionLog: fusionRows.map((f) => ({
      id: f.id,
      ts: f.ts.toISOString(),
      dmaId: f.dmaId,
      situation: f.situation,
      decision: f.decision,
      confidence: f.confidence,
      reviewRequired: f.reviewRequired,
      feedStatus: f.feedStatus as PlatformBundle["fusionLog"][number]["feedStatus"],
      roleGap: f.roleGap,
      emittedBadges: f.emittedBadges,
      roleTrace: f.roleTrace,
    })),
    systemState: sys
      ? {
          activeScenario: sys.activeScenario as ScenarioId,
          globalIngestStatus: sys.globalIngestStatus as "ok" | "degraded" | "down",
          modelDisabled: sys.modelDisabled,
          simulateDbOutage: sys.simulateDbOutage,
          lastReplayAt: sys.lastReplayAt ? sys.lastReplayAt.toISOString() : null,
          policyVersion: sys.policyVersion,
        }
      : {
          activeScenario: "base",
          globalIngestStatus: "ok",
          modelDisabled: false,
          simulateDbOutage: false,
          lastReplayAt: null,
          policyVersion: "v1.0.0",
        },
    boundaries: getBoundaries(),
  };
}

export async function getPlatformSnapshot(): Promise<{
  bundle: PlatformBundle;
  health: BackendHealth;
}> {
  const mem = getMemoryBundle();
  const health = await inspectBackendHealth(mem.systemState.simulateDbOutage);

  if (health.backendMode === "postgres") {
    try {
      const pgBundle = await readPostgresBundle();
      if (pgBundle) {
        return { bundle: pgBundle, health };
      }
    } catch {
      // Fall through cleanly to degraded memory snapshot
    }
  }

  return { bundle: mem, health };
}

export async function replayScenarioInStore(scenario: ScenarioId | "reset"): Promise<{
  bundle: PlatformBundle;
  health: BackendHealth;
}> {
  const start = Date.now();
  const mem = getMemoryBundle();
  const targetScenario: ScenarioId = scenario === "reset" ? "base" : scenario;
  const nextBundle = applyScenarioToBundle(targetScenario, {
    modelDisabled: mem.systemState.modelDisabled,
    simulateDbOutage: mem.systemState.simulateDbOutage,
  });

  globalStore.__jalguardMemoryBundle = nextBundle;
  recordComputeDurationMs(Date.now() - start);
  recordFusionDecisions(nextBundle.fusionLog.length);
  logPlatformEvent("replay.executed", {
    scenario: targetScenario,
    queueTop: nextBundle.queue[0]?.dmaId,
  });

  const health = await inspectBackendHealth(nextBundle.systemState.simulateDbOutage);
  if (health.backendMode === "postgres") {
    await seedPostgresBundle(nextBundle);
  } else if (health.backendMode === "supabase-rest") {
    await seedSupabaseRestBundle(nextBundle);
  }

  return { bundle: nextBundle, health };
}

export async function transitionCaseInStore(params: {
  caseId: string;
  action: "assign" | "acknowledge" | "escalate" | "close" | "reopen";
  actorRole: OperatorRole;
  actorName: string;
  crewId?: string;
  notes?: string;
  resolutionCode?: string;
}): Promise<{
  updatedCase: CaseRecord;
  auditEntry: CaseAuditEntry;
  bundle: PlatformBundle;
}> {
  const { bundle, health } = await getPlatformSnapshot();
  const target = bundle.cases.find((c) => c.caseId === params.caseId);
  if (!target) {
    throw new Error(`Case ${params.caseId} not found`);
  }

  const nowIso = new Date().toISOString();
  let nextStatus: CaseStatus = target.status;
  let nextStep = target.nextStep;
  let owner = target.owner;
  let ownerRole = target.ownerRole;
  let closedAt = target.closedAt;
  let resolutionCode = target.resolutionCode;

  if (params.action === "assign") {
    nextStatus = "ASSIGNED";
    owner = params.crewId ?? target.owner ?? "CREW-N1";
    ownerRole = ownerRole ?? "crew_lead_night";
    nextStep = `Dispatched to ${owner} for field verification`;
  } else if (params.action === "acknowledge") {
    nextStatus = "ACKNOWLEDGED";
    nextStep = `Field crew (${owner ?? "assigned crew"}) en route; SLA active`;
  } else if (params.action === "escalate") {
    nextStatus = "ESCALATED";
    nextStep = "Escalated to NRW analyst for multi-role engineering review";
  } else if (params.action === "close") {
    nextStatus = "CLOSED";
    closedAt = nowIso;
    resolutionCode = params.resolutionCode ?? "leak_repaired";
    nextStep = `Closed (${resolutionCode}); monitoring post-action baseline`;
  } else if (params.action === "reopen") {
    nextStatus = "OPEN";
    closedAt = null;
    resolutionCode = null;
    nextStep = "Reopened for verification";
  }

  target.status = nextStatus;
  target.owner = owner;
  target.ownerRole = ownerRole;
  target.nextStep = nextStep;
  target.updatedAt = nowIso;
  target.closedAt = closedAt;
  target.resolutionCode = resolutionCode;
  if (params.notes) {
    target.notes = params.notes;
  }

  const auditEntry: CaseAuditEntry = {
    caseId: target.caseId,
    ts: nowIso,
    actor: params.actorName,
    actorRole: params.actorRole,
    action: params.action.toUpperCase(),
    notes: params.notes ?? `${params.action} by ${params.actorName} (${params.actorRole})`,
    payload: {
      status: nextStatus,
      owner,
      resolutionCode,
    },
  };
  bundle.caseAudit.unshift(auditEntry);
  globalStore.__jalguardMemoryBundle = bundle;

  recordCaseTransition();
  logPlatformEvent("case.transition", {
    caseId: target.caseId,
    action: params.action,
    status: nextStatus,
    actorRole: params.actorRole,
  });

  if (health.backendMode === "postgres") {
    const db = getDb();
    if (db) {
      await db.transaction(async (tx) => {
        await tx
          .update(schema.cases)
          .set({
            status: nextStatus,
            owner,
            ownerRole,
            nextStep,
            updatedAt: new Date(nowIso),
            closedAt: closedAt ? new Date(closedAt) : null,
            resolutionCode,
            notes: target.notes,
          })
          .where(eq(schema.cases.caseId, target.caseId));
        await tx.insert(schema.caseAudit).values({
          caseId: auditEntry.caseId,
          ts: new Date(auditEntry.ts),
          actor: auditEntry.actor,
          actorRole: auditEntry.actorRole,
          action: auditEntry.action,
          notes: auditEntry.notes,
          payload: auditEntry.payload,
        });
      });
    }
  } else if (health.backendMode === "supabase-rest") {
    const sb = createAdminSupabaseClient();
    if (sb) {
      await sb
        .from("cases")
        .update({
          status: nextStatus,
          owner,
          owner_role: ownerRole,
          next_step: nextStep,
          updated_at: nowIso,
          closed_at: closedAt,
          resolution_code: resolutionCode,
          notes: target.notes,
        })
        .eq("case_id", target.caseId);
      await sb.from("case_audit").insert({
        case_id: auditEntry.caseId,
        ts: auditEntry.ts,
        actor: auditEntry.actor,
        actor_role: auditEntry.actorRole,
        action: auditEntry.action,
        notes: auditEntry.notes,
        payload: auditEntry.payload,
      });
    }
  }

  return { updatedCase: target, auditEntry, bundle };
}

export async function toggleResilienceInStore(params: {
  modelDisabled?: boolean;
  simulateDbOutage?: boolean;
}): Promise<{ bundle: PlatformBundle; health: BackendHealth }> {
  const mem = getMemoryBundle();
  const nextModelDisabled = params.modelDisabled ?? mem.systemState.modelDisabled;
  const nextDbOutage = params.simulateDbOutage ?? mem.systemState.simulateDbOutage;

  mem.systemState.modelDisabled = nextModelDisabled;
  mem.systemState.simulateDbOutage = nextDbOutage;

  const start = Date.now();
  const { queue, fusionLog } = computeQueueAndFusion({
    dmas: mem.dmas,
    crews: mem.crews,
    criticalSites: mem.criticalSites,
    pressureEvents: mem.pressureEvents,
    metrics: mem.metrics,
    overlays: mem.overlays,
    reports: mem.reports,
    workOrders: mem.workOrders,
    modelDisabled: nextModelDisabled,
    nowIso: new Date().toISOString(),
  });
  recordComputeDurationMs(Date.now() - start);
  mem.queue = queue;
  mem.fusionLog = fusionLog;
  globalStore.__jalguardMemoryBundle = mem;

  logPlatformEvent("resilience.toggled", {
    modelDisabled: nextModelDisabled,
    simulateDbOutage: nextDbOutage,
  });

  const health = await inspectBackendHealth(nextDbOutage);
  if (health.backendMode === "postgres") {
    await seedPostgresBundle(mem);
  }
  return { bundle: mem, health };
}

export async function ingestMetricsCsvInStore(params: {
  csvText: string;
  fileName: string;
}): Promise<{
  acceptedCount: number;
  rejects: PlatformBundle["ingestRejects"];
  bundle: PlatformBundle;
}> {
  const mem = getMemoryBundle();
  const validDmaIds = new Set(mem.dmas.map((d) => d.dmaId));
  const res = parseDmaMetricsCsv({
    csvText: params.csvText,
    fileName: params.fileName,
    validDmaIds,
    source: "scenario",
  });

  if (res.rejects.length > 0) {
    mem.ingestRejects.push(...res.rejects);
    recordIngestRejects(res.rejects.length);
    logPlatformEvent("ingest.rejected", {
      file: params.fileName,
      rejectedCount: res.rejects.length,
    });
  }

  if (res.accepted.length > 0) {
    mem.metrics.push(...res.accepted);
    const { queue, fusionLog } = computeQueueAndFusion({
      dmas: mem.dmas,
      crews: mem.crews,
      criticalSites: mem.criticalSites,
      pressureEvents: mem.pressureEvents,
      metrics: mem.metrics,
      overlays: mem.overlays,
      reports: mem.reports,
      workOrders: mem.workOrders,
      modelDisabled: mem.systemState.modelDisabled,
    });
    mem.queue = queue;
    mem.fusionLog = fusionLog;
    logPlatformEvent("ingest.accepted", {
      file: params.fileName,
      acceptedCount: res.accepted.length,
    });
  }

  globalStore.__jalguardMemoryBundle = mem;
  return {
    acceptedCount: res.accepted.length,
    rejects: res.rejects,
    bundle: mem,
  };
}
