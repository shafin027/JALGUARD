import { formatUtcShort } from "@/lib/time";
import type {
  FeedOverlay,
  FeedStatus,
  InferenceMetricInput,
  PressureEvent,
  RoleContribution,
  WorkOrder,
} from "@/lib/types";

export interface HydraulicAssessment {
  dmaId: string;
  feedStatus: FeedStatus;
  lastLiveAt: string | null;
  openPressureEvents: PressureEvent[];
  activeWorkOrders: WorkOrder[];
  maxSlaUrgencyScore: number;
  inflowMissing: boolean;
  roleGap: string | null;
  evidence: string[];
  score: number;
  contribution: RoleContribution;
}

const REFERENCE_NOW_MS = Date.parse("2025-12-01T18:00:00Z");

export function assessHydraulicRole(params: {
  dmaId: string;
  pressureEvents: PressureEvent[];
  overlays: FeedOverlay[];
  workOrders: WorkOrder[];
  latestMetric: InferenceMetricInput | null;
}): HydraulicAssessment {
  const overlay = params.overlays.find((o) => o.dmaId === params.dmaId);
  const events = params.pressureEvents.filter((e) => e.dmaId === params.dmaId);
  const openEvents = events.filter((e) => e.tsEnd === null || e.severity === "high");

  const activeWorkOrders = params.workOrders.filter(
    (w) => w.dmaId === params.dmaId && w.status !== "closed",
  );

  let feedStatus: FeedStatus = overlay?.feedStatus ?? "live";
  if (!overlay && params.latestMetric?.dataQualityFlags.includes("stale")) {
    feedStatus = "stale";
  }

  const lastLiveAt =
    overlay?.lastLiveAt ?? params.latestMetric?.obsTs ?? events[0]?.tsStart ?? null;
  const inflowMissing = params.latestMetric ? params.latestMetric.inflowKl === null : false;

  const evidence: string[] = [];
  let score = 0.15;
  let roleGap: string | null = null;

  for (const ev of openEvents) {
    evidence.push(`${ev.eventId} ${ev.severity} · ${ev.pressureKpa} kPa`);
    score += ev.severity === "high" ? 0.35 : ev.severity === "medium" ? 0.22 : 0.1;
  }

  let maxSlaUrgencyScore = 0;
  for (const wo of activeWorkOrders) {
    const openDays = Math.max(
      1,
      Math.round((REFERENCE_NOW_MS - Date.parse(wo.openedAt)) / (24 * 60 * 60 * 1000)),
    );
    evidence.push(`${wo.woId} ${wo.type} (${openDays}d · SLA ${wo.slaHoursRemaining}h)`);
    const slaFactor = wo.slaHoursRemaining <= 36 ? 0.35 : wo.slaHoursRemaining <= 72 ? 0.22 : 0.1;
    maxSlaUrgencyScore = Math.max(maxSlaUrgencyScore, slaFactor);
    score += slaFactor;
  }

  if (feedStatus === "offline") {
    roleGap = `Hydraulic sensor ${overlay?.sensorId ?? "feed"} offline since ${lastLiveAt ? formatUtcShort(lastLiveAt) : "unknown"}`;
    evidence.push(`sensor OFFLINE since ${lastLiveAt ? formatUtcShort(lastLiveAt) : "unknown"}`);
    score = Math.min(score, 0.35);
  } else if (feedStatus === "stale") {
    evidence.push(`pressure feed stale (${lastLiveAt ? formatUtcShort(lastLiveAt) : "delayed"})`);
    score = score * 0.8;
  }

  if (inflowMissing) {
    evidence.push("partial metric (inflow_kl missing)");
  }

  const clampedScore = Number(Math.min(0.95, score).toFixed(2));
  const status: RoleContribution["status"] =
    feedStatus === "offline"
      ? "offline"
      : feedStatus === "stale" || inflowMissing
        ? "degraded"
        : "active";

  const summary =
    feedStatus === "offline"
      ? roleGap!
      : feedStatus === "stale"
        ? `Stale pressure telemetry since ${lastLiveAt ? formatUtcShort(lastLiveAt) : "delayed"}; using last-good reading`
        : openEvents.length > 0 || activeWorkOrders.length > 0
          ? `${openEvents.length} pressure event(s), ${activeWorkOrders.length} active WO(s)`
          : "Pressure nominal; no urgent open work orders";

  return {
    dmaId: params.dmaId,
    feedStatus,
    lastLiveAt,
    openPressureEvents: openEvents,
    activeWorkOrders,
    maxSlaUrgencyScore,
    inflowMissing,
    roleGap,
    evidence,
    score: clampedScore,
    contribution: {
      roleId: "R2",
      roleName: "Hydraulic / Stress Analyst",
      status,
      score: clampedScore,
      summary,
      signals: evidence,
    },
  };
}
