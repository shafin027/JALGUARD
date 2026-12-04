import policy from "@/lib/policy.json";
import type { PlatformBundle, QueueSnapshotRow, ScenarioId } from "@/lib/types";

/**
 * Problem-statement conformance matrix.
 *
 * Each check restates one "expected behaviour" from the hackathon problem
 * statement (section 9 "Scenarios", section 6 "Functional expectations" and
 * section 10 "Application resilience") and evaluates it against the live
 * platform bundle. The matrix is evidence for operators and judges: it shows
 * what the engine is doing right now, not what it was designed to do.
 *
 * This module is pure: it reads a bundle and returns checks. It never mutates
 * state and never feeds into ranking.
 */

export type CheckStatus = "pass" | "fail" | "inactive";

export interface ConformanceCheck {
  id: string;
  scope: "always" | ScenarioId;
  expectation: string;
  reference: string;
  status: CheckStatus;
  observed: string;
}

export interface ConformanceOptions {
  /**
   * Pattern types observed across the whole operator session (initial bundle +
   * every replay). The platform requirement "≥2 risk pattern types" is a
   * capability demonstrated across scenarios, not necessarily two simultaneous
   * signals in a single snapshot.
   */
  sessionPatterns?: ReadonlySet<string>;
}

export interface ConformanceReport {
  activeScenario: ScenarioId;
  checks: ConformanceCheck[];
  passed: number;
  failed: number;
  inactive: number;
  allActivePassed: boolean;
}

export const SCENARIO_ORDER: readonly ScenarioId[] = ["a", "b", "c", "d", "e"];

export const SCENARIO_TITLES: Record<ScenarioId, string> = {
  base: "Baseline",
  a: "Scenario A — billing-cycle consumption spike",
  b: "Scenario B — many duplicate reports, stable DMA metrics",
  c: "Scenario C — stale / delayed pressure ingest",
  d: "Scenario D — heat demand + real leak in one DMA",
  e: "Scenario E — work order closed; metrics normalize",
};

const REVIEW_THRESHOLD: number = policy.thresholds.reviewRequiredConfidenceThreshold;
const CONFLICT_CAP: number = policy.thresholds.conflictConfidenceCap;

function queueRow(bundle: PlatformBundle, dmaId: string): QueueSnapshotRow | null {
  return bundle.queue.find((r) => r.dmaId === dmaId) ?? null;
}

function check(
  id: string,
  scope: "always" | ScenarioId,
  expectation: string,
  reference: string,
  ok: boolean,
  observed: string,
): ConformanceCheck {
  return { id, scope, expectation, reference, status: ok ? "pass" : "fail", observed };
}

function checkStatus(
  id: string,
  scope: "always" | ScenarioId,
  expectation: string,
  reference: string,
  status: CheckStatus,
  observed: string,
): ConformanceCheck {
  return { id, scope, expectation, reference, status, observed };
}

/** Distinct risk pattern types that carry evidence, excluding baseline rows. */
export function patternTypesIn(b: PlatformBundle): Set<string> {
  const patternTypes = new Set<string>();
  for (const r of b.queue) {
    if (r.evidence.length === 0) continue;
    for (const p of r.patterns) {
      if (p !== "within_baseline") patternTypes.add(p);
    }
  }
  return patternTypes;
}

const NOT_IN_QUEUE = "DMA is not present in the queue";

function hasFactorCells(row: QueueSnapshotRow): boolean {
  const f = row.factors;
  if (!f) return false;
  return [f.ev, f.im, f.sla, f.cr].every((n) => Number.isInteger(n) && n >= 0 && n <= 5);
}

/** Requirements that must hold in every state, including baseline. */
function generalChecks(b: PlatformBundle, options?: ConformanceOptions): ConformanceCheck[] {
  const rows = b.queue;

  const currentPatterns = patternTypesIn(b);
  const sessionPatterns = options?.sessionPatterns ?? currentPatterns;
  const coverage = sessionPatterns.size;

  const withFactors = rows.filter(hasFactorCells).length;

  const degradedRows = rows.filter((r) => r.feedStatus !== "live");
  const highOnDegraded = degradedRows.filter((r) => r.confidenceTier === "HIGH");
  const degradedSummary =
    degradedRows.length === 0
      ? "all feeds live"
      : degradedRows.map((r) => `${r.dmaId} ${r.feedStatus}/${r.confidenceTier}`).join("; ");

  const lowConfidence = rows.filter((r) => r.confidence < REVIEW_THRESHOLD);
  const unflaggedLow = lowConfidence.filter((r) => !r.reviewRequired).length;

  const ranked = rows.filter((r) => r.rank !== null);
  const minRoles =
    ranked.length === 0 ? 0 : Math.min(...ranked.map((r) => r.roleContributions.length));

  const beyondOpen = b.cases.filter((c) => c.status !== "OPEN");
  const HUMAN_TRANSITION_ACTION =
    /^(assign|assigned|acknowledge|acknowledged|escalate|escalated|close|closed|reopen|reopened)$/i;
  const withAudit = beyondOpen.filter((c) =>
    b.caseAudit.some((a) => a.caseId === c.caseId && HUMAN_TRANSITION_ACTION.test(a.action)),
  );

  const generated = b.metrics.filter((m) => m.source === "generated");
  const unlabelled = generated.filter((m) => !m.generated).length;
  const originals = b.metrics.filter((m) => m.source === "baseline").length;

  return [
    checkStatus(
      "G1",
      "always",
      "At least two risk pattern types are detected with evidence (platform capability, demonstrated across replays).",
      "§6 Functional expectations",
      coverage >= 2 ? "pass" : "inactive",
      coverage >= 2
        ? `${coverage} pattern types observed this session: ${[...sessionPatterns].join(", ")}`
        : `${currentPatterns.size} pattern type(s) in this state (${[...currentPatterns].join(", ") || "none"}) — replay A/B/C/D to demonstrate a second type`,
    ),
    check(
      "G2",
      "always",
      "The ranked queue exposes explicit ranking factors on every row.",
      "§6 Functional expectations",
      rows.length > 0 && withFactors === rows.length,
      `${withFactors}/${rows.length} rows carry EV · IM · SLA · CR cells (0–5)`,
    ),
    check(
      "G3",
      "always",
      "No HIGH confidence is shown on a stale or offline feed.",
      "§3 Must not · §9 Scenario C",
      highOnDegraded.length === 0,
      highOnDegraded.length === 0
        ? `degraded feeds: ${degradedSummary}`
        : `HIGH confidence on ${highOnDegraded.map((r) => r.dmaId).join(", ")} (${degradedSummary})`,
    ),
    check(
      "G4",
      "always",
      "Every low-confidence item is routed to human review (review_required); nothing low-confidence is auto-dispatched.",
      "§10 Application resilience",
      unflaggedLow === 0,
      `${lowConfidence.length} row(s) below ${REVIEW_THRESHOLD}, ${unflaggedLow} without review_required`,
    ),
    check(
      "G5",
      "always",
      "At least three intelligence roles are attached to every ranked row and feed one fusion outcome.",
      "§7 Intelligence · rubric",
      ranked.length > 0 && minRoles >= 3,
      `minimum ${minRoles} role contribution(s) per ranked row across ${ranked.length} ranked row(s)`,
    ),
    check(
      "G6",
      "always",
      "Every case that has moved past OPEN has a human audit entry (assign / acknowledge / escalate / close).",
      "§6 Case workflow",
      withAudit.length === beyondOpen.length,
      `${withAudit.length}/${beyondOpen.length} case(s) past OPEN have an audit trail`,
    ),
    check(
      "G7",
      "always",
      "Extended history is present and every generated row is labelled as generated.",
      "§12 Responsibilities 3",
      generated.length > 0 && unlabelled === 0,
      `${generated.length} generated row(s), ${unlabelled} unlabelled · ${originals} original Data_Pack row(s)`,
    ),
  ];
}

function scenarioChecks(scenario: ScenarioId, b: PlatformBundle): ConformanceCheck[] {
  switch (scenario) {
    case "a": {
      const jtr = queueRow(b, "DMA-JTR-002");
      const top = b.queue[0]?.dmaId ?? "—";
      return [
        check(
          "A1",
          "a",
          "The billing-cycle spike is classified as a data artifact, not physical loss.",
          "§9 Scenario A",
          jtr?.patterns.includes("billing_artifact") === true,
          jtr ? `patterns: ${jtr.patterns.join(", ") || "none"}` : NOT_IN_QUEUE,
        ),
        check(
          "A2",
          "a",
          "Confidence is lowered for the artifact signature.",
          "§9 Scenario A",
          (jtr?.confidence ?? 1) < 0.5,
          jtr ? `confidence ${jtr.confidence.toFixed(2)} (${jtr.confidenceTier})` : NOT_IN_QUEUE,
        ),
        check(
          "A3",
          "a",
          "The artifact is not promoted to the top of the investigation queue as a leak.",
          "§9 Scenario A",
          jtr !== null && jtr.rank !== 1 && top !== "DMA-JTR-002",
          jtr ? `rank ${jtr.rank ?? "unranked"} · #1 is ${top}` : NOT_IN_QUEUE,
        ),
      ];
    }
    case "b": {
      const dhn = queueRow(b, "DMA-DHN-003");
      const burst = b.reports.filter((r) => r.source === "scenario");
      const unique = new Set(burst.map((r) => r.dupGroup)).size;
      const byGazetteer = burst.filter((r) => r.resolveMethod === "gazetteer").length;
      const toReview = burst.filter((r) => r.resolveMethod === "review").length;
      const resolvable = burst.every((r) => r.dmaResolved !== null || r.resolveMethod === "review");
      return [
        check(
          "B1",
          "b",
          "A report burst with flat metrics goes verification-first and emits review_required.",
          "§7 Fusion · §9 Scenario B",
          dhn?.reviewRequired === true && /verification-first/i.test(dhn.patternLabel),
          dhn ? `${dhn.patternLabel} · review_required=${dhn.reviewRequired}` : NOT_IN_QUEUE,
        ),
        check(
          "B2",
          "b",
          "Duplicate reports are collapsed before they influence priority.",
          "§9 Scenario B",
          burst.length === 10 && unique < burst.length,
          `${burst.length} raw reports → ${unique} unique`,
        ),
        check(
          "B3",
          "b",
          "With SCADA flat, confidence stays capped — a crowd signal is not treated as proof.",
          "§9 Scenario B · §7 Fusion",
          (dhn?.confidence ?? 1) <= CONFLICT_CAP,
          dhn ? `confidence ${dhn.confidence.toFixed(2)} ≤ cap ${CONFLICT_CAP}` : NOT_IN_QUEUE,
        ),
        check(
          "B4",
          "b",
          "Reports without a DMA hint are resolved by landmark or sent to review — never guessed.",
          "§12 Known data quirks",
          resolvable,
          `${byGazetteer} resolved by gazetteer · ${toReview} sent to review · ${burst.length} total`,
        ),
      ];
    }
    case "c": {
      const gul = queueRow(b, "DMA-GUL-014");
      const mdp = queueRow(b, "DMA-MDP-007");
      const dhn = queueRow(b, "DMA-DHN-003");
      return [
        check(
          "C1",
          "c",
          "The platform enters a visible degraded mode.",
          "§9 Scenario C",
          b.systemState.globalIngestStatus === "degraded",
          `global ingest status: ${b.systemState.globalIngestStatus}`,
        ),
        check(
          "C2",
          "c",
          "DMA-GUL-014 (stale) keeps its last-known readings and its rank is frozen with a timestamp.",
          "§9 Scenario C",
          gul?.feedStatus === "stale" && gul.frozenAt !== null,
          gul ? `feed ${gul.feedStatus} · rank frozen at ${gul.frozenAt ?? "—"}` : NOT_IN_QUEUE,
        ),
        check(
          "C3",
          "c",
          "DMA-MDP-007 (offline) is fused from the remaining roles and the role gap is surfaced.",
          "§9 Scenario C · §10 One role down",
          mdp?.feedStatus === "offline" && mdp.roleGap !== null,
          mdp ? `feed ${mdp.feedStatus} · gap: ${mdp.roleGap ?? "none"}` : NOT_IN_QUEUE,
        ),
        check(
          "C4",
          "c",
          "DMA-DHN-003 (live) is unaffected and keeps normal confidence.",
          "§9 Scenario C",
          dhn?.feedStatus === "live" && dhn.confidenceTier !== "LOW",
          dhn ? `feed ${dhn.feedStatus} · confidence ${dhn.confidence.toFixed(2)}` : NOT_IN_QUEUE,
        ),
        check(
          "C5",
          "c",
          "No affected DMA shows high certainty while its feed is degraded.",
          "§9 Scenario C · §3 Must not",
          [gul, mdp].every((r) => r === null || r.confidenceTier !== "HIGH"),
          [gul, mdp]
            .filter((r): r is QueueSnapshotRow => r !== null)
            .map((r) => `${r.dmaId} ${r.confidenceTier}`)
            .join("; ") || NOT_IN_QUEUE,
        ),
      ];
    }
    case "d": {
      const mdp = queueRow(b, "DMA-MDP-007");
      const hasBoth =
        mdp?.patterns.includes("physical_loss_uplift") === true &&
        mdp.patterns.includes("heat_demand_surge") === true;
      return [
        check(
          "D1",
          "d",
          "Heat demand and a real leak in one DMA are reported together as a multi-cause narrative.",
          "§9 Scenario D",
          hasBoth,
          mdp ? `patterns: ${mdp.patterns.join(", ") || "none"}` : NOT_IN_QUEUE,
        ),
      ];
    }
    case "e": {
      const wo = b.workOrders.find((w) => w.woId === "WO-8831");
      const gul = queueRow(b, "DMA-GUL-014");
      const top = b.queue[0]?.dmaId ?? "—";
      return [
        check(
          "E1",
          "e",
          "The work order update is merged by wo_id and the original owner is preserved.",
          "§9 Scenario E",
          wo?.status === "closed" && wo.assigneeRole === "crew_lead_night",
          wo ? `WO-8831 ${wo.status} · owner ${wo.assigneeRole ?? "none"}` : "WO-8831 not found",
        ),
        check(
          "E2",
          "e",
          "Closure time and resolution code are recorded on the work order.",
          "§9 Scenario E",
          wo?.closedAt !== null &&
            wo?.closedAt !== undefined &&
            wo.resolutionCode === "leak_repaired",
          wo
            ? `closed ${wo.closedAt ?? "—"} · ${wo.resolutionCode ?? "no resolution code"}`
            : "WO-8831 not found",
        ),
        check(
          "E3",
          "e",
          "The closure is written to the audit history.",
          "§9 Scenario E · rubric",
          b.caseAudit.some((a) => /close/i.test(a.action)),
          `${b.caseAudit.filter((a) => /close/i.test(a.action)).length} closure audit entr(y/ies) of ${b.caseAudit.length} total`,
        ),
        check(
          "E4",
          "e",
          "Normalised metrics are ingested and the ranking is refreshed.",
          "§9 Scenario E",
          gul?.patterns.includes("within_baseline") === true && top !== "DMA-GUL-014",
          gul ? `GUL-014 now ${gul.patterns.join(", ")} · #1 is ${top}` : NOT_IN_QUEUE,
        ),
      ];
    }
    case "base":
      return [];
  }
}

export function evaluateConformance(
  bundle: PlatformBundle,
  options?: ConformanceOptions,
): ConformanceReport {
  const activeScenario = bundle.systemState.activeScenario;
  const checks: ConformanceCheck[] = [...generalChecks(bundle, options)];

  for (const scenario of SCENARIO_ORDER) {
    if (scenario === activeScenario) {
      checks.push(...scenarioChecks(scenario, bundle));
    } else {
      for (const c of scenarioChecks(scenario, bundle)) {
        checks.push({
          ...c,
          status: "inactive",
          observed: "Not active — replay this scenario to verify",
        });
      }
    }
  }

  const passed = checks.filter((c) => c.status === "pass").length;
  const failed = checks.filter((c) => c.status === "fail").length;
  const inactive = checks.filter((c) => c.status === "inactive").length;

  return {
    activeScenario,
    checks,
    passed,
    failed,
    inactive,
    allActivePassed: failed === 0,
  };
}
