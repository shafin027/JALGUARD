export type DataQualityFlag = "ok" | "estimated" | "stale" | "interpolated" | "billing_batch";

export type ScenarioId = "base" | "a" | "b" | "c" | "d" | "e";

export type OperatorRole = "coordinator" | "crew" | "analyst";

export type ConfidenceTier = "HIGH" | "MED" | "LOW";

export type RiskPatternType =
  | "physical_loss_uplift"
  | "billing_artifact"
  | "heat_demand_surge"
  | "report_burst_conflict"
  | "hydraulic_stress"
  | "within_baseline";

export type FeedStatus = "live" | "stale" | "offline";

export type MetricSource = "baseline" | "scenario" | "generated" | "holdout";

export type WorkOrderType =
  "suspected_leak" | "meter_audit" | "pressure_survey" | "illegal_connection_review";

export type WorkOrderStatus = "open" | "assigned" | "in_progress" | "closed" | "escalated";

export type CaseStatus = "OPEN" | "ASSIGNED" | "ACKNOWLEDGED" | "ESCALATED" | "CLOSED";

export type ResolveMethod = "hint" | "gazetteer" | "coords" | "review";

export interface DmaMaster {
  dmaId: string;
  name: string;
  zoneCode: string;
  centroidLat: number;
  centroidLon: number;
  populationEst: number;
  pipeKmEst: number;
  parentDmaId: string | null;
}

export interface Crew {
  crewId: string;
  crewName: string;
  crewType: "acoustic_survey" | "excavation_repair" | "pressure_survey" | "meter_audit";
  assigneeRole: string | null;
  shift: "day" | "night";
  shiftStart: string;
  shiftEnd: string;
  status: "available" | "busy" | "off_shift";
  baseZoneCode: string | null;
  maxJobsPerShift: number;
}

export interface CriticalSite {
  siteId: string;
  name: string;
  siteType: "school" | "clinic" | "hospital" | "other";
  dmaId: string;
  lat: number;
  lon: number;
}

export interface LandmarkEntry {
  landmarkId: string;
  landmark: string;
  aliases: string[];
  dmaId: string;
  lat: number;
  lon: number;
}

export interface PressureEvent {
  eventId: string;
  dmaId: string;
  tsStart: string;
  tsEnd: string | null;
  severity: "low" | "medium" | "high";
  pressureKpa: number;
  sensorId: string;
  feedStatus: FeedStatus;
}

/**
 * Raw metric record stored from ingest. `groundTruthTag` is strictly isolated
 * for offline validation only and never enters inference inputs.
 */
export interface DmaMetricRecord {
  id?: number;
  dmaId: string;
  ts: string;
  obsTs: string;
  appliedTs: string;
  meteredConsumptionKl: number;
  nightFlowKlH: number;
  inflowKl: number | null;
  dataQualityFlags: DataQualityFlag[];
  source: MetricSource;
  generated: boolean;
  groundTruthTag: string | null;
}

/**
 * Inference-safe metric projection: `groundTruthTag` is omitted at type level.
 */
export type InferenceMetricInput = Omit<DmaMetricRecord, "groundTruthTag">;

export interface FeedOverlay {
  dmaId: string;
  sensorId: string;
  feedStatus: FeedStatus;
  lastLiveAt: string;
  appliedTs: string;
  dataQualityFlags: DataQualityFlag[];
}

export interface CitizenReport {
  reportId: string;
  ts: string;
  channel: "app" | "call_center" | "social" | "ward_booth";
  text: string;
  languageLabel: "bn" | "en" | "mixed";
  languageDetected: "bn" | "en" | "banglish" | "mixed";
  landmark: string | null;
  dmaIdHint: string | null;
  dmaResolved: string | null;
  resolveMethod: ResolveMethod;
  lat: number | null;
  lon: number | null;
  duplicateOf: string | null;
  isDuplicate: boolean;
  dupGroup: string;
  ambiguousIntent: boolean;
  source: "baseline" | "scenario";
}

export interface WorkOrder {
  woId: string;
  dmaId: string;
  openedAt: string;
  type: WorkOrderType;
  status: WorkOrderStatus;
  priorityHint: "low" | "medium" | "high";
  slaHoursRemaining: number;
  assigneeRole: string | null;
  closedAt: string | null;
  resolutionCode: string | null;
  notes: string | null;
}

export interface RoleContribution {
  roleId: "R1" | "R2" | "R3" | "R4" | "R5";
  roleName: string;
  status: "active" | "degraded" | "offline" | "fallback";
  score: number;
  summary: string;
  signals: string[];
}

export interface FactorCells {
  ev: number; // 0..5
  im: number; // 0..5
  sla: number; // 0..5
  cr: number; // 0..5
}

export interface QueueSnapshotRow {
  dmaId: string;
  dmaName: string;
  rank: number | null;
  score: number;
  patterns: RiskPatternType[];
  patternLabel: string;
  evidence: string[];
  factors: FactorCells;
  roleContributions: RoleContribution[];
  crewSummary: string;
  dispatchableTonight: boolean;
  confidence: number;
  confidenceTier: ConfidenceTier;
  reviewRequired: boolean;
  feedStatus: FeedStatus;
  frozenAt: string | null;
  roleGap: string | null;
  nextStep: string;
  caveat: string | null;
  policyVersion: string;
  fallbackMode: boolean;
  updatedAt: string;
}

export interface CaseAuditEntry {
  id?: number;
  caseId: string;
  ts: string;
  actor: string;
  actorRole: OperatorRole;
  action: string;
  notes: string | null;
  payload: Record<string, unknown>;
}

export interface CaseRecord {
  caseId: string;
  dmaId: string;
  woId: string | null;
  title: string;
  status: CaseStatus;
  owner: string | null;
  ownerRole: string | null;
  confidence: number;
  reviewRequired: boolean;
  patternTags: RiskPatternType[];
  rankAtCreate: number | null;
  nextStep: string;
  resolutionCode: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
}

export interface IngestReject {
  id?: number;
  ts: string;
  file: string;
  rowIndex: number;
  reason: string;
  field: string;
  raw: Record<string, unknown>;
}

export interface FusionLogEntry {
  id?: number;
  ts: string;
  dmaId: string;
  situation: string;
  decision: string;
  confidence: number;
  reviewRequired: boolean;
  feedStatus: FeedStatus;
  roleGap: string | null;
  emittedBadges: string[];
  roleTrace: Record<string, unknown>;
}

export interface SystemState {
  activeScenario: ScenarioId;
  globalIngestStatus: "ok" | "degraded" | "down";
  modelDisabled: boolean;
  simulateDbOutage: boolean;
  lastReplayAt: string | null;
  policyVersion: string;
}

export interface DmaBoundaryFeature {
  type: "Feature";
  properties: { dma_id: string; name: string };
  geometry: {
    type: "Polygon";
    coordinates: number[][][];
  };
}

export interface PlatformBundle {
  dmas: DmaMaster[];
  crews: Crew[];
  criticalSites: CriticalSite[];
  landmarks: LandmarkEntry[];
  pressureEvents: PressureEvent[];
  metrics: DmaMetricRecord[];
  overlays: FeedOverlay[];
  reports: CitizenReport[];
  workOrders: WorkOrder[];
  cases: CaseRecord[];
  caseAudit: CaseAuditEntry[];
  queue: QueueSnapshotRow[];
  ingestRejects: IngestReject[];
  fusionLog: FusionLogEntry[];
  systemState: SystemState;
  boundaries: DmaBoundaryFeature[];
}
