import policy from "@/lib/policy.json";
import { formatUtcShort } from "@/lib/time";
import type {
  ConfidenceTier,
  DmaMaster,
  FusionLogEntry,
  QueueSnapshotRow,
  RiskPatternType,
} from "@/lib/types";
import type { HydraulicAssessment } from "./r2-hydraulic";
import type { ImpactRankAssessment } from "./r4-ranker";
import type { TemporalAssessment } from "./r1-temporal";
import type { CitizenAssessment } from "./r3-citizen";
import type { MlAssessment } from "./r5-ml";

export interface FusionOutput {
  row: QueueSnapshotRow;
  logEntry: FusionLogEntry | null;
}

function tierFromConfidence(conf: number): ConfidenceTier {
  if (conf >= 0.8) return "HIGH";
  if (conf >= 0.55) return "MED";
  return "LOW";
}

export function fuseDmaIntelligence(params: {
  dma: DmaMaster;
  temporal: TemporalAssessment;
  hydraulic: HydraulicAssessment;
  citizen: CitizenAssessment;
  impact: ImpactRankAssessment;
  ml?: MlAssessment;
  nowIso: string;
}): FusionOutput {
  const { dma, temporal, hydraulic, citizen, impact, ml, nowIso } = params;
  const patterns: RiskPatternType[] = [...temporal.causes];
  const evidence: string[] = [...temporal.evidence, ...citizen.evidence, ...hydraulic.evidence];

  if (impact.nearestCriticalSiteNote && temporal.causes.includes("physical_loss_uplift")) {
    evidence.push(impact.nearestCriticalSiteNote);
  }

  let confidence = 0.65;
  let reviewRequired = false;
  let patternLabel = "Within baseline";
  let nextStep = "Monitor scheduled telemetry";
  let caveat: string | null = null;
  let frozenAt: string | null = null;
  let score = impact.weightedScore;

  const isBillingArtifact = temporal.causes.includes("billing_artifact");
  const isPhysicalLeak = temporal.causes.includes("physical_loss_uplift");
  const isHeatSurge = temporal.causes.includes("heat_demand_surge");
  const hasBurstConflict = citizen.burstDetected && !isPhysicalLeak;
  const hasHydraulicStress =
    !isBillingArtifact &&
    !hasBurstConflict &&
    isPhysicalLeak &&
    hydraulic.openPressureEvents.length > 0 &&
    hydraulic.feedStatus !== "offline";

  if (hasHydraulicStress && !patterns.includes("hydraulic_stress")) {
    patterns.push("hydraulic_stress");
  }

  if (isBillingArtifact) {
    confidence = 0.15;
    reviewRequired = true;
    patternLabel = "Billing artifact signature";
    nextStep = "Meter audit review — do not treat negative apparent loss as physical leak";
    caveat =
      "Negative apparent loss + flat night flow = billing batch artifact. Meter audit review required.";
    score = 0.08;
  } else if (hasBurstConflict) {
    patterns.splice(0, patterns.length, "report_burst_conflict");
    confidence = 0.41;
    reviewRequired = true;
    patternLabel = "Report flood — verification-first";
    nextStep = "Verification-first field check — crowd burst without SCADA corroboration";
    caveat = `Fusion conflict: ${citizen.burstRawCount} raw / ${citizen.burstUniqueCount} unique reports ↑ while night flow stays flat (${temporal.latestNightFlow.toFixed(1)} kL/h). Crowd burst without SCADA corroboration; verification-first required.`;
    score = Number(Math.max(score, 0.52).toFixed(4));
  } else if (isPhysicalLeak && isHeatSurge) {
    patternLabel = "Night-flow uplift + heat demand surge";
    confidence = 0.72;
    reviewRequired = false;
    nextStep = "Acoustic + pressure verification for sustained leak alongside demand surge";
    caveat =
      "Multi-cause pattern: sustained night-flow uplift (+62%) AND concurrent daytime heat demand surge reported together.";
  } else if (isPhysicalLeak && citizen.uniqueCount >= 2) {
    patternLabel = "Night-flow uplift + report cluster";
    confidence = 0.78;
    reviewRequired = false;
    nextStep = "Acoustic verification — verify before excavation";
    caveat =
      "Suspected loss — needs verification. Acoustic survey next; no excavation before confirmation.";
  } else if (isPhysicalLeak) {
    patternLabel = "Night-flow uplift (physical signature)";
    confidence = 0.71;
    reviewRequired = false;
    nextStep = impact.dispatchableTonight
      ? "Dispatch verification survey under crew capacity"
      : "Needs pressure-survey crew; queue for next available shift";
    caveat = impact.dispatchableTonight
      ? "Suspected loss — needs verification."
      : "Needs pressure-survey crew; next shift window.";
  } else {
    patternLabel =
      hydraulic.feedStatus === "live" ? "Baseline normal · feed LIVE" : "Within baseline";
    confidence = hydraulic.feedStatus === "live" ? 0.9 : 0.78;
    reviewRequired = false;
    nextStep = "Routine monitoring";
    caveat = temporal.billingClearedRecently
      ? "11-30 billing artifact cleared; night flow within baseline."
      : hydraulic.feedStatus === "live"
        ? "Live feed → full confidence; monitored."
        : null;
  }

  // R5 (trained logistic model) may nudge suspicion confidence for physical-leak
  // patterns only, within a hard ±0.08 band — and never into HIGH tier. Without
  // field verification, "suspected loss" must stay MED at most (0.79 cap), even
  // when the model is maximally confident. Artifact, burst-conflict and
  // degraded-feed caps remain rule-owned.
  if (ml && isPhysicalLeak && !isBillingArtifact && !hasBurstConflict) {
    const delta = (ml.probability - 0.5) * 0.16;
    confidence = Number(Math.max(0.15, Math.min(0.79, confidence + delta)).toFixed(2));
    score = Number(
      Math.max(0, Math.min(1, score + (ml.probability - 0.5) * 0.1)).toFixed(4),
    );
    evidence.unshift(
      `R5 ML P(leak onset)=${ml.probability.toFixed(2)} · ${ml.modelVersion ?? "heuristic fallback"}`,
    );
  }

  // Apply Scenario C / degraded telemetry & partial-record penalties
  if (hydraulic.inflowMissing) {
    confidence = Math.max(0.15, confidence - policy.thresholds.missingInflowConfidencePenalty);
    reviewRequired =
      reviewRequired || confidence < policy.thresholds.reviewRequiredConfidenceThreshold;
    caveat = `${caveat ? `${caveat} ` : ""}Partial metric record (inflow_kl missing) — confidence reduced.`;
  }

  if (hydraulic.feedStatus === "stale") {
    frozenAt = hydraulic.lastLiveAt ?? temporal.latestObsTs;
    confidence = Number(
      Math.max(0.2, confidence - policy.thresholds.staleConfidencePenalty).toFixed(2),
    );
    caveat = `Pressure feed delayed (stale since ${formatUtcShort(frozenAt)}) — rank frozen at last-good observation timestamp; confidence reduced.`;
    nextStep = "Verify sensor health + keep manual review before field action";
  } else if (hydraulic.feedStatus === "offline") {
    frozenAt = hydraulic.lastLiveAt ?? temporal.latestObsTs;
    confidence = Number(
      Math.max(0.18, confidence - policy.thresholds.offlineConfidencePenalty).toFixed(2),
    );
    reviewRequired = true;
    caveat = `Hydraulic role gap (${hydraulic.roleGap}) — fused remaining roles; gap surfaced.`;
    nextStep = "Manual engineering review required while hydraulic sensor offline";
  }

  confidence = Number(Math.max(0.05, Math.min(0.95, confidence)).toFixed(2));
  if (confidence < policy.thresholds.reviewRequiredConfidenceThreshold) {
    reviewRequired = true;
  }
  const confidenceTier = tierFromConfidence(confidence);

  const row: QueueSnapshotRow = {
    dmaId: dma.dmaId,
    dmaName: dma.name,
    rank: null,
    score,
    patterns,
    patternLabel,
    evidence: [...new Set(evidence)].slice(0, 6),
    factors: impact.factors,
    roleContributions: [
      temporal.contribution,
      hydraulic.contribution,
      citizen.contribution,
      impact.contribution,
      ...(ml ? [ml.contribution] : []),
    ],
    crewSummary: impact.crewSummary,
    dispatchableTonight: impact.dispatchableTonight,
    confidence,
    confidenceTier,
    reviewRequired,
    feedStatus: hydraulic.feedStatus,
    frozenAt,
    roleGap: hydraulic.roleGap,
    nextStep,
    caveat,
    policyVersion: policy.version,
    fallbackMode: false,
    updatedAt: nowIso,
  };

  const shouldLog =
    isBillingArtifact ||
    hasBurstConflict ||
    isPhysicalLeak ||
    hydraulic.feedStatus !== "live" ||
    isHeatSurge;

  const logEntry: FusionLogEntry | null = shouldLog
    ? {
        ts: frozenAt ?? temporal.latestObsTs ?? nowIso,
        dmaId: dma.dmaId,
        situation: patternLabel,
        decision: caveat ?? nextStep,
        confidence,
        reviewRequired,
        feedStatus: hydraulic.feedStatus,
        roleGap: hydraulic.roleGap,
        emittedBadges: [
          ...(reviewRequired ? ["review_required"] : []),
          ...(hydraulic.feedStatus === "stale" ? ["STALE"] : []),
          ...(hydraulic.feedStatus === "offline" ? ["ROLE_GAP"] : []),
          ...(isBillingArtifact ? ["artifact"] : []),
          confidence.toFixed(2),
        ],
        roleTrace: {
          r1: temporal.score,
          r2: hydraulic.score,
          r3: citizen.score,
          r4: impact.weightedScore,
          ...(ml ? { r5: ml.probability } : {}),
        },
      }
    : null;

  return { row, logEntry };
}
