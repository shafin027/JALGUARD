import policy from "@/lib/policy.json";
import type {
  Crew,
  CriticalSite,
  DmaMaster,
  FeedOverlay,
  QueueSnapshotRow,
  WorkOrder,
} from "@/lib/types";

/**
 * Deterministic Fallback Ranker used when the primary ML/statistical intelligence
 * pipeline is disabled (model kill-switch resilience test). Ranks solely by
 * open work order SLA, critical site count, and available crew match, forcing
 * `reviewRequired = true` and low confidence.
 */
export function buildFallbackQueue(params: {
  dmas: DmaMaster[];
  crews: Crew[];
  criticalSites: CriticalSite[];
  workOrders: WorkOrder[];
  overlays: FeedOverlay[];
  nowIso: string;
}): QueueSnapshotRow[] {
  const rows: QueueSnapshotRow[] = params.dmas.map((dma) => {
    const activeWos = params.workOrders.filter(
      (w) => w.dmaId === dma.dmaId && w.status !== "closed",
    );
    const sites = params.criticalSites.filter((s) => s.dmaId === dma.dmaId);
    const overlay = params.overlays.find((o) => o.dmaId === dma.dmaId);
    const feedStatus = overlay?.feedStatus ?? "live";
    const minSla = activeWos.reduce(
      (min, w) => Math.min(min, w.slaHoursRemaining),
      Number.POSITIVE_INFINITY,
    );

    const slaFactor = minSla <= 36 ? 4 : minSla <= 72 ? 3 : activeWos.length > 0 ? 2 : 0;
    const imFactor = sites.length >= 2 ? 4 : sites.length === 1 ? 3 : 1;
    const availableNightCrew = params.crews.find((c) => c.status === "available");
    const crFactor =
      activeWos.some((w) => w.type === "suspected_leak") && availableNightCrew ? 4 : 1;
    const score = Number(((slaFactor * 0.5 + imFactor * 0.3 + crFactor * 0.2) / 5).toFixed(4));

    return {
      dmaId: dma.dmaId,
      dmaName: dma.name,
      rank: null,
      score,
      patterns: activeWos.length > 0 ? ["hydraulic_stress"] : ["within_baseline"],
      patternLabel:
        activeWos.length > 0
          ? "Fallback SLA rule rank (intel offline)"
          : "Fallback baseline (intel offline)",
      evidence: [
        ...activeWos.map((w) => `${w.woId} SLA ${w.slaHoursRemaining}h`),
        ...(sites.length > 0 ? [`${sites.length} critical site(s)`] : []),
      ],
      factors: { ev: 1, im: imFactor, sla: slaFactor, cr: crFactor },
      roleContributions: [
        {
          roleId: "R1",
          roleName: "Temporal / NRW Sentinel",
          status: "fallback",
          score: 0,
          summary: "Bypassed — model service kill-switch active",
          signals: [],
        },
        {
          roleId: "R2",
          roleName: "Hydraulic / Stress Analyst",
          status: "fallback",
          score: slaFactor / 5,
          summary: "Fallback WO SLA heuristic only",
          signals: activeWos.map((w) => `${w.woId} SLA ${w.slaHoursRemaining}h`),
        },
        {
          roleId: "R3",
          roleName: "Citizen Signal NLP",
          status: "fallback",
          score: 0,
          summary: "Bypassed — model service kill-switch active",
          signals: [],
        },
        {
          roleId: "R4",
          roleName: "Impact & Constraint Ranker",
          status: "fallback",
          score,
          summary: "Deterministic SLA + critical site fallback",
          signals: [`SLA=${slaFactor}/5 IM=${imFactor}/5`],
        },
      ],
      crewSummary: availableNightCrew
        ? `${availableNightCrew.crewId} (manual check)`
        : "Manual assign",
      dispatchableTonight: Boolean(availableNightCrew && activeWos.length > 0),
      confidence: 0.3,
      confidenceTier: "LOW",
      reviewRequired: true,
      feedStatus,
      frozenAt: overlay?.lastLiveAt ?? null,
      roleGap: "Intelligence roles disabled — fallback ranker active",
      nextStep: "Manual coordinator review required before any field action",
      caveat:
        "Model service unavailable (kill-switch active): serving deterministic SLA fallback ranker with manual_review enforced.",
      policyVersion: `${policy.version}-fallback`,
      fallbackMode: true,
      updatedAt: params.nowIso,
    };
  });

  rows.sort((a, b) => b.score - a.score || a.dmaId.localeCompare(b.dmaId));
  let rankIdx = 1;
  return rows.map((row) => {
    const ranked = row.score > 0.25;
    return { ...row, rank: ranked ? rankIdx++ : null };
  });
}
