import { z } from "zod";

export const DATA_QUALITY_FLAGS = [
  "ok",
  "estimated",
  "stale",
  "interpolated",
  "billing_batch",
] as const;

export const dataQualityFlagSchema = z.enum(DATA_QUALITY_FLAGS);

const isoDateTimeSchema = z
  .string()
  .trim()
  .min(1, "Timestamp is required")
  .refine((val) => !Number.isNaN(Date.parse(val)) && /^\d{4}-\d{2}-\d{2}T/.test(val), {
    message: "Invalid ISO 8601 date-time format",
  });

const nonNegativeNumberSchema = z.preprocess(
  (val) => {
    if (typeof val === "number") return val;
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed === "") return Number.NaN;
      return Number(trimmed);
    }
    return Number.NaN;
  },
  z
    .number({ invalid_type_error: "Expected a numeric value" })
    .refine((n) => Number.isFinite(n), { message: "Must be a valid finite number" })
    .refine((n) => n >= 0, { message: "Value must be >= 0" }),
);

const optionalNonNegativeNumberSchema = z.preprocess((val) => {
  if (val === undefined || val === null) return null;
  if (typeof val === "string" && val.trim() === "") return null;
  if (typeof val === "string") return Number(val.trim());
  return val;
}, z.number().finite().min(0, "Value must be >= 0").nullable());

const optionalNullableNumberSchema = z.preprocess((val) => {
  if (val === undefined || val === null) return null;
  if (typeof val === "string" && val.trim() === "") return null;
  if (typeof val === "string") return Number(val.trim());
  return val;
}, z.number().finite().nullable());

export function normalizeNullableString(val: unknown): string | null {
  if (val === undefined || val === null) return null;
  if (typeof val !== "string") return String(val);
  const trimmed = val.trim();
  if (trimmed === "" || trimmed.toLowerCase() === "null") return null;
  return trimmed;
}

export function parsePipeFlags(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === "string") {
    return raw
      .split("|")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

export const dmaMasterSchema = z.object({
  dma_id: z
    .string()
    .trim()
    .regex(/^DMA-[A-Z]{3}-[0-9]{3}$/, "dma_id must match DMA-XXX-000"),
  name: z.string().trim().min(1),
  zone_code: z.string().trim().min(1),
  centroid_lat: z.coerce.number().finite(),
  centroid_lon: z.coerce.number().finite(),
  population_est: z.coerce.number().int().min(0).default(0),
  pipe_km_est: z.coerce.number().min(0).default(0),
  parent_dma_id: z.preprocess(normalizeNullableString, z.string().nullable()),
});

export const dmaMetricIngestSchema = z.object({
  dma_id: z.string().trim().min(1, "dma_id is required"),
  ts: isoDateTimeSchema,
  metered_consumption_kl: nonNegativeNumberSchema,
  night_flow_kl_h: nonNegativeNumberSchema,
  inflow_kl: optionalNonNegativeNumberSchema.default(null),
  data_quality_flags: z.preprocess(
    parsePipeFlags,
    z.array(dataQualityFlagSchema).min(1, "At least one valid data_quality_flag is required"),
  ),
  ground_truth_tag: z.preprocess(normalizeNullableString, z.string().nullable().default(null)),
});

export const citizenReportIngestSchema = z.object({
  report_id: z.string().trim().min(1),
  ts: isoDateTimeSchema,
  channel: z.enum(["app", "call_center", "social", "ward_booth"]),
  text: z.string().trim().min(1).max(2000),
  language: z.enum(["bn", "en", "mixed"]),
  landmark: z.preprocess(normalizeNullableString, z.string().nullable().default(null)),
  dma_id_hint: z.preprocess(normalizeNullableString, z.string().nullable().default(null)),
  lat: optionalNullableNumberSchema.default(null),
  lon: optionalNullableNumberSchema.default(null),
  duplicate_of: z.preprocess(normalizeNullableString, z.string().nullable().default(null)),
});

export const workOrderIngestSchema = z.object({
  wo_id: z.string().trim().min(1),
  dma_id: z.string().trim().min(1),
  opened_at: isoDateTimeSchema,
  type: z.enum(["suspected_leak", "meter_audit", "pressure_survey", "illegal_connection_review"]),
  status: z.enum(["open", "assigned", "in_progress", "closed", "escalated"]),
  priority_hint: z.enum(["low", "medium", "high"]),
  sla_hours_remaining: z.coerce.number().finite(),
  assignee_role: z.preprocess(normalizeNullableString, z.string().nullable().default(null)),
  closed_at: z.preprocess(normalizeNullableString, isoDateTimeSchema.nullable().default(null)),
  resolution_code: z.preprocess(normalizeNullableString, z.string().nullable().default(null)),
  notes: z.preprocess(normalizeNullableString, z.string().nullable().default(null)),
});

export const workOrderUpdateSchema = z.object({
  wo_id: z.string().trim().min(1),
  status: z.enum(["open", "assigned", "in_progress", "closed", "escalated"]),
  closed_at: z.preprocess(normalizeNullableString, isoDateTimeSchema.nullable().default(null)),
  resolution_code: z.preprocess(normalizeNullableString, z.string().nullable().default(null)),
  notes: z.preprocess(normalizeNullableString, z.string().nullable().default(null)),
});

export const pressureEventIngestSchema = z.object({
  event_id: z.string().trim().min(1),
  dma_id: z.string().trim().min(1),
  ts_start: isoDateTimeSchema,
  ts_end: z.preprocess(normalizeNullableString, isoDateTimeSchema.nullable().default(null)),
  severity: z.enum(["low", "medium", "high"]),
  pressure_kpa: nonNegativeNumberSchema,
  sensor_id: z.string().trim().min(1),
  feed_status: z.enum(["live", "stale", "offline"]),
});

export const pressureFeedStatusSchema = z.object({
  _note: z.string().optional(),
  global_ingest_status: z.enum(["ok", "degraded", "down"]),
  sensors: z.array(
    z.object({
      sensor_id: z.string().trim().min(1),
      dma_id: z.string().trim().min(1),
      feed_status: z.enum(["live", "stale", "offline"]),
      last_live_at: isoDateTimeSchema,
    }),
  ),
  dma_metric_overlay: z.array(
    z.object({
      dma_id: z.string().trim().min(1),
      ts: isoDateTimeSchema,
      data_quality_flags: z.array(dataQualityFlagSchema).min(1),
    }),
  ),
});

export const crewIngestSchema = z.object({
  crew_id: z.string().trim().min(1),
  crew_name: z.string().trim().min(1),
  crew_type: z.enum(["acoustic_survey", "excavation_repair", "pressure_survey", "meter_audit"]),
  assignee_role: z.preprocess(normalizeNullableString, z.string().nullable().default(null)),
  shift: z.enum(["day", "night"]),
  shift_start: isoDateTimeSchema,
  shift_end: isoDateTimeSchema,
  status: z.enum(["available", "busy", "off_shift"]),
  base_zone_code: z.preprocess(normalizeNullableString, z.string().nullable().default(null)),
  max_jobs_per_shift: z.coerce.number().int().min(1),
});

export const criticalSiteIngestSchema = z.object({
  site_id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  site_type: z.enum(["school", "clinic", "hospital", "other"]),
  dma_id: z.string().trim().min(1),
  lat: z.coerce.number().finite(),
  lon: z.coerce.number().finite(),
});

export const landmarkGazetteerIngestSchema = z.object({
  landmark_id: z.string().trim().min(1),
  landmark: z.string().trim().min(1),
  aliases: z.preprocess(parsePipeFlags, z.array(z.string().min(1))),
  dma_id: z.string().trim().min(1),
  lat: z.coerce.number().finite(),
  lon: z.coerce.number().finite(),
});

export const caseTransitionBodySchema = z.object({
  action: z.enum(["assign", "acknowledge", "escalate", "close", "reopen"]),
  actorRole: z.enum(["coordinator", "crew", "analyst"]),
  actorName: z.string().trim().min(1).max(80),
  crewId: z.string().trim().min(1).max(40).optional(),
  notes: z.string().trim().max(500).optional(),
  resolutionCode: z
    .enum(["leak_repaired", "false_positive_billing", "demand_surge_cleared", "no_fault_found"])
    .optional(),
});

export const replayRequestSchema = z.object({
  scenario: z.enum(["base", "a", "b", "c", "d", "e", "reset"]),
});

export const resilienceRequestSchema = z.object({
  modelDisabled: z.boolean().optional(),
  simulateDbOutage: z.boolean().optional(),
});
