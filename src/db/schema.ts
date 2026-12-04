import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const dmaMaster = pgTable("dma_master", {
  dmaId: text("dma_id").primaryKey(),
  name: text("name").notNull(),
  zoneCode: text("zone_code").notNull(),
  centroidLat: doublePrecision("centroid_lat").notNull(),
  centroidLon: doublePrecision("centroid_lon").notNull(),
  populationEst: integer("population_est").notNull().default(0),
  pipeKmEst: doublePrecision("pipe_km_est").notNull().default(0),
  parentDmaId: text("parent_dma_id"),
});

export const crews = pgTable("crews", {
  crewId: text("crew_id").primaryKey(),
  crewName: text("crew_name").notNull(),
  crewType: text("crew_type").notNull(),
  assigneeRole: text("assignee_role"),
  shift: text("shift").notNull(),
  shiftStart: timestamp("shift_start", { withTimezone: true }).notNull(),
  shiftEnd: timestamp("shift_end", { withTimezone: true }).notNull(),
  status: text("status").notNull(),
  baseZoneCode: text("base_zone_code"),
  maxJobsPerShift: integer("max_jobs_per_shift").notNull().default(1),
});

export const criticalSites = pgTable("critical_sites", {
  siteId: text("site_id").primaryKey(),
  name: text("name").notNull(),
  siteType: text("site_type").notNull(),
  dmaId: text("dma_id")
    .notNull()
    .references(() => dmaMaster.dmaId),
  lat: doublePrecision("lat").notNull(),
  lon: doublePrecision("lon").notNull(),
});

export const landmarkGazetteer = pgTable("landmark_gazetteer", {
  landmarkId: text("landmark_id").primaryKey(),
  landmark: text("landmark").notNull(),
  aliases: jsonb("aliases").$type<string[]>().notNull(),
  dmaId: text("dma_id")
    .notNull()
    .references(() => dmaMaster.dmaId),
  lat: doublePrecision("lat").notNull(),
  lon: doublePrecision("lon").notNull(),
});

export const pressureEvents = pgTable("pressure_events", {
  eventId: text("event_id").primaryKey(),
  dmaId: text("dma_id")
    .notNull()
    .references(() => dmaMaster.dmaId),
  tsStart: timestamp("ts_start", { withTimezone: true }).notNull(),
  tsEnd: timestamp("ts_end", { withTimezone: true }),
  severity: text("severity").notNull(),
  pressureKpa: doublePrecision("pressure_kpa").notNull(),
  sensorId: text("sensor_id").notNull(),
  feedStatus: text("feed_status").notNull(),
});

export const dmaMetrics = pgTable(
  "dma_metrics",
  {
    id: serial("id").primaryKey(),
    dmaId: text("dma_id")
      .notNull()
      .references(() => dmaMaster.dmaId),
    ts: timestamp("ts", { withTimezone: true }).notNull(),
    obsTs: timestamp("obs_ts", { withTimezone: true }).notNull(),
    appliedTs: timestamp("applied_ts", { withTimezone: true }).notNull(),
    meteredConsumptionKl: doublePrecision("metered_consumption_kl").notNull(),
    nightFlowKlH: doublePrecision("night_flow_kl_h").notNull(),
    inflowKl: doublePrecision("inflow_kl"),
    dataQualityFlags: jsonb("data_quality_flags").$type<string[]>().notNull(),
    source: text("source").notNull(),
    generated: boolean("generated").notNull().default(false),
    groundTruthTag: text("ground_truth_tag"),
  },
  (table) => [uniqueIndex("dma_metrics_natural_idx").on(table.dmaId, table.ts, table.source)],
);

export const feedOverlays = pgTable("feed_overlays", {
  dmaId: text("dma_id")
    .primaryKey()
    .references(() => dmaMaster.dmaId),
  sensorId: text("sensor_id").notNull(),
  feedStatus: text("feed_status").notNull(),
  lastLiveAt: timestamp("last_live_at", { withTimezone: true }).notNull(),
  appliedTs: timestamp("applied_ts", { withTimezone: true }).notNull(),
  dataQualityFlags: jsonb("data_quality_flags").$type<string[]>().notNull(),
});

export const citizenReports = pgTable("citizen_reports", {
  reportId: text("report_id").primaryKey(),
  ts: timestamp("ts", { withTimezone: true }).notNull(),
  channel: text("channel").notNull(),
  text: text("text").notNull(),
  languageLabel: text("language_label").notNull(),
  languageDetected: text("language_detected").notNull(),
  landmark: text("landmark"),
  dmaIdHint: text("dma_id_hint"),
  dmaResolved: text("dma_resolved"),
  resolveMethod: text("resolve_method").notNull(),
  lat: doublePrecision("lat"),
  lon: doublePrecision("lon"),
  duplicateOf: text("duplicate_of"),
  isDuplicate: boolean("is_duplicate").notNull().default(false),
  dupGroup: text("dup_group").notNull(),
  ambiguousIntent: boolean("ambiguous_intent").notNull().default(false),
  source: text("source").notNull().default("baseline"),
});

export const workOrders = pgTable("work_orders", {
  woId: text("wo_id").primaryKey(),
  dmaId: text("dma_id")
    .notNull()
    .references(() => dmaMaster.dmaId),
  openedAt: timestamp("opened_at", { withTimezone: true }).notNull(),
  type: text("type").notNull(),
  status: text("status").notNull(),
  priorityHint: text("priority_hint").notNull(),
  slaHoursRemaining: doublePrecision("sla_hours_remaining").notNull(),
  assigneeRole: text("assignee_role"),
  closedAt: timestamp("closed_at", { withTimezone: true }),
  resolutionCode: text("resolution_code"),
  notes: text("notes"),
});

export const cases = pgTable("cases", {
  caseId: text("case_id").primaryKey(),
  dmaId: text("dma_id")
    .notNull()
    .references(() => dmaMaster.dmaId),
  woId: text("wo_id"),
  title: text("title").notNull(),
  status: text("status").notNull(),
  owner: text("owner"),
  ownerRole: text("owner_role"),
  confidence: doublePrecision("confidence").notNull(),
  reviewRequired: boolean("review_required").notNull().default(false),
  patternTags: jsonb("pattern_tags").$type<string[]>().notNull(),
  rankAtCreate: integer("rank_at_create"),
  nextStep: text("next_step").notNull(),
  resolutionCode: text("resolution_code"),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  closedAt: timestamp("closed_at", { withTimezone: true }),
});

export const caseAudit = pgTable("case_audit", {
  id: serial("id").primaryKey(),
  caseId: text("case_id")
    .notNull()
    .references(() => cases.caseId),
  ts: timestamp("ts", { withTimezone: true }).notNull(),
  actor: text("actor").notNull(),
  actorRole: text("actor_role").notNull(),
  action: text("action").notNull(),
  notes: text("notes"),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
});

export const queueSnapshot = pgTable("queue_snapshot", {
  dmaId: text("dma_id")
    .primaryKey()
    .references(() => dmaMaster.dmaId),
  dmaName: text("dma_name").notNull(),
  rank: integer("rank"),
  score: doublePrecision("score").notNull(),
  patterns: jsonb("patterns").$type<string[]>().notNull(),
  patternLabel: text("pattern_label").notNull(),
  evidence: jsonb("evidence").$type<string[]>().notNull(),
  factors: jsonb("factors").$type<Record<string, number>>().notNull(),
  roleContributions: jsonb("role_contributions").$type<Array<Record<string, unknown>>>().notNull(),
  crewSummary: text("crew_summary").notNull(),
  dispatchableTonight: boolean("dispatchable_tonight").notNull().default(false),
  confidence: doublePrecision("confidence").notNull(),
  confidenceTier: text("confidence_tier").notNull(),
  reviewRequired: boolean("review_required").notNull().default(false),
  feedStatus: text("feed_status").notNull(),
  frozenAt: text("frozen_at"),
  roleGap: text("role_gap"),
  nextStep: text("next_step").notNull(),
  caveat: text("caveat"),
  policyVersion: text("policy_version").notNull(),
  fallbackMode: boolean("fallback_mode").notNull().default(false),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const ingestRejects = pgTable("ingest_rejects", {
  id: serial("id").primaryKey(),
  ts: timestamp("ts", { withTimezone: true }).notNull(),
  file: text("file").notNull(),
  rowIndex: integer("row_index").notNull(),
  reason: text("reason").notNull(),
  field: text("field").notNull(),
  raw: jsonb("raw").$type<Record<string, unknown>>().notNull(),
});

export const fusionLog = pgTable("fusion_log", {
  id: serial("id").primaryKey(),
  ts: timestamp("ts", { withTimezone: true }).notNull(),
  dmaId: text("dma_id").notNull(),
  situation: text("situation").notNull(),
  decision: text("decision").notNull(),
  confidence: doublePrecision("confidence").notNull(),
  reviewRequired: boolean("review_required").notNull().default(false),
  feedStatus: text("feed_status").notNull(),
  roleGap: text("role_gap"),
  emittedBadges: jsonb("emitted_badges").$type<string[]>().notNull(),
  roleTrace: jsonb("role_trace").$type<Record<string, unknown>>().notNull(),
});

export const systemState = pgTable("system_state", {
  key: text("key").primaryKey(),
  activeScenario: text("active_scenario").notNull().default("base"),
  globalIngestStatus: text("global_ingest_status").notNull().default("ok"),
  modelDisabled: boolean("model_disabled").notNull().default(false),
  simulateDbOutage: boolean("simulate_db_outage").notNull().default(false),
  lastReplayAt: timestamp("last_replay_at", { withTimezone: true }),
  policyVersion: text("policy_version").notNull().default("v1.0.0"),
});
