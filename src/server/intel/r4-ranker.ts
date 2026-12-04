import policy from "@/lib/policy.json";
import { haversineMeters } from "@/lib/time";
import type {
  CaseRecord,
  Crew,
  CriticalSite,
  DmaMaster,
  FactorCells,
  RoleContribution,
  WorkOrder,
} from "@/lib/types";
import type { HydraulicAssessment } from "./r2-hydraulic";
import type { TemporalAssessment } from "./r1-temporal";
import type { CitizenAssessment } from "./r3-citizen";

export interface ImpactRankAssessment {
  dmaId: string;
  factors: FactorCells;
  weightedScore: number;
  crewSummary: string;
  dispatchableTonight: boolean;
  nearestCriticalSiteNote: string | null;
  contribution: RoleContribution;
}

const WO_TO_CREW_TYPE: Record<WorkOrder["type"], Crew["crewType"]> = {
  suspected_leak: "acoustic_survey",
  pressure_survey: "pressure_survey",
  meter_audit: "meter_audit",
  illegal_connection_review: "acoustic_survey",
};

function clampCells(val: number): number {
  return Math.max(0, Math.min(5, Math.round(val)));
}

export function assessImpactAndCrewRole(params: {
  dma: DmaMaster;
  crews: Crew[];
  criticalSites: CriticalSite[];
  temporal: TemporalAssessment;
  hydraulic: HydraulicAssessment;
  citizen: CitizenAssessment;
  activeCases?: CaseRecord[];
}): ImpactRankAssessment {
  const { dma, crews, criticalSites, temporal, hydraulic, citizen, activeCases = [] } = params;
  const dmaSites = criticalSites.filter((s) => s.dmaId === dma.dmaId);

  let nearestCriticalSiteNote: string | null = null;
  if (dmaSites.length > 0) {
    const sorted = [...dmaSites].sort(
      (a, b) =>
        haversineMeters(dma.centroidLat, dma.centroidLon, a.lat, a.lon) -
        haversineMeters(dma.centroidLat, dma.centroidLon, b.lat, b.lon),
    );
    const closest = sorted[0]!;
    const dist = haversineMeters(dma.centroidLat, dma.centroidLon, closest.lat, closest.lon);
    nearestCriticalSiteNote = `${closest.siteType} ${dist} m`;
  }

  // Crew matching under shift constraints (Data_Pack/samples/crews.csv)
  const primaryWo = hydraulic.activeWorkOrders[0] ?? null;
  const requiredCrewType: Crew["crewType"] = primaryWo
    ? WO_TO_CREW_TYPE[primaryWo.type]
    : temporal.causes.includes("billing_artifact")
      ? "meter_audit"
      : "acoustic_survey";

  const matchingCrews = crews.filter((c) => c.crewType === requiredCrewType);
  const availableCrew = matchingCrews.find((c) => c.status === "available") ?? null;
  const offShiftCrew = matchingCrews.find((c) => c.status === "off_shift") ?? null;

  let crewSummary = "—";
  let dispatchableTonight = false;
  let crewFitScore = 0.35;

  if (temporal.causes.includes("billing_artifact")) {
    crewSummary = offShiftCrew ? `${offShiftCrew.crewId} · next shift` : "meter_audit team";
    crewFitScore = 0.1;
  } else if (temporal.causes.includes("within_baseline") && !citizen.burstDetected) {
    crewSummary = "—";
    crewFitScore = 0.15;
  } else if (availableCrew) {
    const activeAssignedToCrew = activeCases.filter(
      (c) =>
        c.status !== "CLOSED" &&
        c.status !== "OPEN" &&
        c.owner === availableCrew.crewId &&
        c.dmaId !== dma.dmaId,
    ).length;
    const remainingCap = Math.max(0, availableCrew.maxJobsPerShift - activeAssignedToCrew);
    if (remainingCap > 0) {
      crewSummary = `${availableCrew.crewId} ✓ avail (${remainingCap}/${availableCrew.maxJobsPerShift} cap)`;
      dispatchableTonight = true;
      crewFitScore = 1.0;
    } else {
      crewSummary = `${availableCrew.crewId} · capacity full (${availableCrew.maxJobsPerShift}/${availableCrew.maxJobsPerShift})`;
      dispatchableTonight = false;
      crewFitScore = 0.35;
    }
  } else if (offShiftCrew) {
    crewSummary = `${offShiftCrew.crewId} · off shift`;
    dispatchableTonight = false;
    crewFitScore = 0.4;
  } else if (primaryWo) {
    crewSummary = `${requiredCrewType} queued`;
    crewFitScore = 0.5;
  }

  const evidenceComposite = Math.min(
    1,
    temporal.score * 0.55 + hydraulic.score * 0.3 + citizen.score * 0.25,
  );
  const impactComposite = Math.min(
    1,
    (dma.populationEst / 55000) * 0.55 +
      (dmaSites.some((s) => s.siteType === "hospital" || s.siteType === "clinic") ? 0.35 : 0.15) +
      (temporal.latestApparentLoss !== null && temporal.latestApparentLoss > 40 ? 0.25 : 0),
  );
  const slaComposite =
    hydraulic.activeWorkOrders.length > 0
      ? Math.min(1, hydraulic.maxSlaUrgencyScore * 2.5 + 0.15)
      : citizen.burstDetected
        ? 0.9
        : 0.15;

  const isArtifactOnly = temporal.causes.includes("billing_artifact");
  const ev = isArtifactOnly ? 0 : clampCells(evidenceComposite * 5);
  const im = isArtifactOnly ? 2 : clampCells(impactComposite * 5);
  const sla = isArtifactOnly ? 0 : clampCells(slaComposite * 5);
  const cr = isArtifactOnly ? 0 : clampCells(crewFitScore * 5);

  const rawWeighted =
    temporal.score * policy.weights.temporal +
    hydraulic.score * policy.weights.hydraulic +
    citizen.score * policy.weights.citizen +
    (impactComposite * 0.5 + slaComposite * 0.35 + crewFitScore * 0.15) * policy.weights.impactSla;

  const weightedScore = Number((isArtifactOnly ? 0.08 : Math.min(1, rawWeighted)).toFixed(4));

  return {
    dmaId: dma.dmaId,
    factors: { ev, im, sla, cr },
    weightedScore,
    crewSummary,
    dispatchableTonight,
    nearestCriticalSiteNote,
    contribution: {
      roleId: "R4",
      roleName: "Impact & Constraint Ranker",
      status: "active",
      score: weightedScore,
      summary: dispatchableTonight
        ? `Dispatchable tonight via ${crewSummary}${nearestCriticalSiteNote ? ` · ${nearestCriticalSiteNote}` : ""}`
        : `Crew/shift constrained (${crewSummary})`,
      signals: [
        `EV=${ev}/5 IM=${im}/5 SLA=${sla}/5 CR=${cr}/5`,
        ...(nearestCriticalSiteNote ? [nearestCriticalSiteNote] : []),
        `crew: ${crewSummary}`,
      ],
    },
  };
}
