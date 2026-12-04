import type {
  CaseRecord,
  CitizenReport,
  Crew,
  CriticalSite,
  DmaMaster,
  DmaMetricRecord,
  FeedOverlay,
  FusionLogEntry,
  InferenceMetricInput,
  PressureEvent,
  QueueSnapshotRow,
  WorkOrder,
} from "@/lib/types";
import { buildFallbackQueue } from "./fallback-ranker";
import { fuseDmaIntelligence } from "./fusion";
import { assessTemporalRole } from "./r1-temporal";
import { assessHydraulicRole } from "./r2-hydraulic";
import { assessCitizenRole } from "./r3-citizen";
import { assessImpactAndCrewRole } from "./r4-ranker";
import { featuresFromTemporal, scoreRisk } from "./r5-ml";

/**
 * Strips `groundTruthTag` before any inference role or ranker inspects metrics.
 */
export function stripGroundTruthTags(metrics: DmaMetricRecord[]): InferenceMetricInput[] {
  return metrics.map(({ groundTruthTag: _ignored, ...safeRow }) => safeRow);
}

export function computeQueueAndFusion(params: {
  dmas: DmaMaster[];
  crews: Crew[];
  criticalSites: CriticalSite[];
  pressureEvents: PressureEvent[];
  metrics: DmaMetricRecord[];
  overlays: FeedOverlay[];
  reports: CitizenReport[];
  workOrders: WorkOrder[];
  activeCases?: CaseRecord[];
  modelDisabled: boolean;
  nowIso?: string;
}): { queue: QueueSnapshotRow[]; fusionLog: FusionLogEntry[] } {
  const nowIso = params.nowIso ?? new Date().toISOString();

  if (params.modelDisabled) {
    const fallbackQueue = buildFallbackQueue({
      dmas: params.dmas,
      crews: params.crews,
      criticalSites: params.criticalSites,
      workOrders: params.workOrders,
      overlays: params.overlays,
      nowIso,
    });
    return {
      queue: fallbackQueue,
      fusionLog: [
        {
          ts: nowIso,
          dmaId: "GLOBAL",
          situation: "Intelligence model service disabled (kill-switch active)",
          decision: "Switched to deterministic fallback ranker + enforced review_required",
          confidence: 0.3,
          reviewRequired: true,
          feedStatus: "live",
          roleGap: "R1/R3 models disabled",
          emittedBadges: ["FALLBACK", "review_required", "0.30"],
          roleTrace: { fallback: true },
        },
      ],
    };
  }

  const safeMetrics = stripGroundTruthTags(params.metrics);
  const unsortedRows: QueueSnapshotRow[] = [];
  const fusionLog: FusionLogEntry[] = [];

  for (const dma of params.dmas) {
    const dmaMetrics = safeMetrics
      .filter((m) => m.dmaId === dma.dmaId)
      .sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
    const latestMetric = dmaMetrics[dmaMetrics.length - 1] ?? null;

    const temporal = assessTemporalRole(dma.dmaId, safeMetrics);
    const hydraulic = assessHydraulicRole({
      dmaId: dma.dmaId,
      pressureEvents: params.pressureEvents,
      overlays: params.overlays,
      workOrders: params.workOrders,
      latestMetric,
    });
    const citizen = assessCitizenRole(dma.dmaId, params.reports);
    const impact = assessImpactAndCrewRole({
      dma,
      crews: params.crews,
      criticalSites: params.criticalSites,
      temporal,
      hydraulic,
      citizen,
      activeCases: params.activeCases,
    });

    const fused = fuseDmaIntelligence({
      dma,
      temporal,
      hydraulic,
      citizen,
      impact,
      ml: scoreRisk(featuresFromTemporal(temporal)),
      nowIso,
    });
    unsortedRows.push(fused.row);
    if (fused.logEntry) {
      fusionLog.push(fused.logEntry);
    }
  }

  // Sort: prioritized active suspicions & burst reviews first, artifacts & nominal baselines below
  unsortedRows.sort((a, b) => {
    const aPriority = a.patterns.includes("billing_artifact")
      ? 0
      : a.patterns.includes("within_baseline")
        ? 1
        : 2;
    const bPriority = b.patterns.includes("billing_artifact")
      ? 0
      : b.patterns.includes("within_baseline")
        ? 1
        : 2;
    if (aPriority !== bPriority) return bPriority - aPriority;
    return b.score - a.score || a.dmaId.localeCompare(b.dmaId);
  });

  let rank = 1;
  const queue = unsortedRows.map((row) => {
    const isActionable =
      !row.patterns.includes("billing_artifact") &&
      (!row.patterns.includes("within_baseline") || row.feedStatus !== "live" || row.score >= 0.25);
    return {
      ...row,
      rank: isActionable ? rank++ : null,
    };
  });

  fusionLog.sort((a, b) => Date.parse(b.ts) - Date.parse(a.ts));
  return { queue, fusionLog };
}
