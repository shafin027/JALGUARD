-- JalGuard NRW Command Platform — Supabase PostgreSQL Initial Schema
-- Safe to run idempotently in Supabase SQL Editor or via Drizzle migrations.

CREATE TABLE IF NOT EXISTS dma_master (
  dma_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  zone_code TEXT NOT NULL,
  centroid_lat DOUBLE PRECISION NOT NULL,
  centroid_lon DOUBLE PRECISION NOT NULL,
  population_est INTEGER NOT NULL DEFAULT 0,
  pipe_km_est DOUBLE PRECISION NOT NULL DEFAULT 0,
  parent_dma_id TEXT
);

CREATE TABLE IF NOT EXISTS crews (
  crew_id TEXT PRIMARY KEY,
  crew_name TEXT NOT NULL,
  crew_type TEXT NOT NULL,
  assignee_role TEXT,
  shift TEXT NOT NULL,
  shift_start TIMESTAMPTZ NOT NULL,
  shift_end TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL,
  base_zone_code TEXT,
  max_jobs_per_shift INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS critical_sites (
  site_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  site_type TEXT NOT NULL,
  dma_id TEXT NOT NULL REFERENCES dma_master(dma_id),
  lat DOUBLE PRECISION NOT NULL,
  lon DOUBLE PRECISION NOT NULL
);

CREATE TABLE IF NOT EXISTS landmark_gazetteer (
  landmark_id TEXT PRIMARY KEY,
  landmark TEXT NOT NULL,
  aliases JSONB NOT NULL,
  dma_id TEXT NOT NULL REFERENCES dma_master(dma_id),
  lat DOUBLE PRECISION NOT NULL,
  lon DOUBLE PRECISION NOT NULL
);

CREATE TABLE IF NOT EXISTS pressure_events (
  event_id TEXT PRIMARY KEY,
  dma_id TEXT NOT NULL REFERENCES dma_master(dma_id),
  ts_start TIMESTAMPTZ NOT NULL,
  ts_end TIMESTAMPTZ,
  severity TEXT NOT NULL,
  pressure_kpa DOUBLE PRECISION NOT NULL,
  sensor_id TEXT NOT NULL,
  feed_status TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dma_metrics (
  id SERIAL PRIMARY KEY,
  dma_id TEXT NOT NULL REFERENCES dma_master(dma_id),
  ts TIMESTAMPTZ NOT NULL,
  obs_ts TIMESTAMPTZ NOT NULL,
  applied_ts TIMESTAMPTZ NOT NULL,
  metered_consumption_kl DOUBLE PRECISION NOT NULL,
  night_flow_kl_h DOUBLE PRECISION NOT NULL,
  inflow_kl DOUBLE PRECISION,
  data_quality_flags JSONB NOT NULL,
  source TEXT NOT NULL,
  generated BOOLEAN NOT NULL DEFAULT FALSE,
  ground_truth_tag TEXT
);

CREATE UNIQUE INDEX IF NOT EXISTS dma_metrics_natural_idx
  ON dma_metrics(dma_id, ts, source);

CREATE TABLE IF NOT EXISTS feed_overlays (
  dma_id TEXT PRIMARY KEY REFERENCES dma_master(dma_id),
  sensor_id TEXT NOT NULL,
  feed_status TEXT NOT NULL,
  last_live_at TIMESTAMPTZ NOT NULL,
  applied_ts TIMESTAMPTZ NOT NULL,
  data_quality_flags JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS citizen_reports (
  report_id TEXT PRIMARY KEY,
  ts TIMESTAMPTZ NOT NULL,
  channel TEXT NOT NULL,
  text TEXT NOT NULL,
  language_label TEXT NOT NULL,
  language_detected TEXT NOT NULL,
  landmark TEXT,
  dma_id_hint TEXT,
  dma_resolved TEXT,
  resolve_method TEXT NOT NULL,
  lat DOUBLE PRECISION,
  lon DOUBLE PRECISION,
  duplicate_of TEXT,
  is_duplicate BOOLEAN NOT NULL DEFAULT FALSE,
  dup_group TEXT NOT NULL,
  ambiguous_intent BOOLEAN NOT NULL DEFAULT FALSE,
  source TEXT NOT NULL DEFAULT 'baseline'
);

CREATE TABLE IF NOT EXISTS work_orders (
  wo_id TEXT PRIMARY KEY,
  dma_id TEXT NOT NULL REFERENCES dma_master(dma_id),
  opened_at TIMESTAMPTZ NOT NULL,
  type TEXT NOT NULL,
  status TEXT NOT NULL,
  priority_hint TEXT NOT NULL,
  sla_hours_remaining DOUBLE PRECISION NOT NULL,
  assignee_role TEXT,
  closed_at TIMESTAMPTZ,
  resolution_code TEXT,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS cases (
  case_id TEXT PRIMARY KEY,
  dma_id TEXT NOT NULL REFERENCES dma_master(dma_id),
  wo_id TEXT,
  title TEXT NOT NULL,
  status TEXT NOT NULL,
  owner TEXT,
  owner_role TEXT,
  confidence DOUBLE PRECISION NOT NULL,
  review_required BOOLEAN NOT NULL DEFAULT FALSE,
  pattern_tags JSONB NOT NULL,
  rank_at_create INTEGER,
  next_step TEXT NOT NULL,
  resolution_code TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL,
  closed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS case_audit (
  id SERIAL PRIMARY KEY,
  case_id TEXT NOT NULL REFERENCES cases(case_id),
  ts TIMESTAMPTZ NOT NULL,
  actor TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  notes TEXT,
  payload JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS queue_snapshot (
  dma_id TEXT PRIMARY KEY REFERENCES dma_master(dma_id),
  dma_name TEXT NOT NULL,
  rank INTEGER,
  score DOUBLE PRECISION NOT NULL,
  patterns JSONB NOT NULL,
  pattern_label TEXT NOT NULL,
  evidence JSONB NOT NULL,
  factors JSONB NOT NULL,
  role_contributions JSONB NOT NULL,
  crew_summary TEXT NOT NULL,
  dispatchable_tonight BOOLEAN NOT NULL DEFAULT FALSE,
  confidence DOUBLE PRECISION NOT NULL,
  confidence_tier TEXT NOT NULL,
  review_required BOOLEAN NOT NULL DEFAULT FALSE,
  feed_status TEXT NOT NULL,
  frozen_at TEXT,
  role_gap TEXT,
  next_step TEXT NOT NULL,
  caveat TEXT,
  policy_version TEXT NOT NULL,
  fallback_mode BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS ingest_rejects (
  id SERIAL PRIMARY KEY,
  ts TIMESTAMPTZ NOT NULL,
  file TEXT NOT NULL,
  row_index INTEGER NOT NULL,
  reason TEXT NOT NULL,
  field TEXT NOT NULL,
  raw JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS fusion_log (
  id SERIAL PRIMARY KEY,
  ts TIMESTAMPTZ NOT NULL,
  dma_id TEXT NOT NULL,
  situation TEXT NOT NULL,
  decision TEXT NOT NULL,
  confidence DOUBLE PRECISION NOT NULL,
  review_required BOOLEAN NOT NULL DEFAULT FALSE,
  feed_status TEXT NOT NULL,
  role_gap TEXT,
  emitted_badges JSONB NOT NULL,
  role_trace JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS system_state (
  key TEXT PRIMARY KEY,
  active_scenario TEXT NOT NULL DEFAULT 'base',
  global_ingest_status TEXT NOT NULL DEFAULT 'ok',
  model_disabled BOOLEAN NOT NULL DEFAULT FALSE,
  simulate_db_outage BOOLEAN NOT NULL DEFAULT FALSE,
  last_replay_at TIMESTAMPTZ,
  policy_version TEXT NOT NULL DEFAULT 'v1.0.0'
);

-- Enable Row Level Security (RLS) on all tables:
-- Direct anon browser access is denied; Next.js server routes use secret/service role or Postgres pooler.
ALTER TABLE dma_master ENABLE ROW LEVEL SECURITY;
ALTER TABLE crews ENABLE ROW LEVEL SECURITY;
ALTER TABLE critical_sites ENABLE ROW LEVEL SECURITY;
ALTER TABLE landmark_gazetteer ENABLE ROW LEVEL SECURITY;
ALTER TABLE pressure_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE dma_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE feed_overlays ENABLE ROW LEVEL SECURITY;
ALTER TABLE citizen_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE work_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE case_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE queue_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE ingest_rejects ENABLE ROW LEVEL SECURITY;
ALTER TABLE fusion_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE system_state ENABLE ROW LEVEL SECURITY;
