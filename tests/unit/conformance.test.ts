import { describe, expect, it } from "vitest";
import { applyScenarioToBundle, buildBaselineBundle } from "@/server/replay/scenarios";
import { evaluateConformance, patternTypesIn } from "@/lib/conformance";
import type { PlatformBundle, ScenarioId } from "@/lib/types";

const SCENARIOS: readonly ScenarioId[] = ["base", "a", "b", "c", "d", "e"];

function bundleFor(scenario: ScenarioId): PlatformBundle {
  return scenario === "base" ? buildBaselineBundle() : applyScenarioToBundle(scenario);
}

function failing(report: ReturnType<typeof evaluateConformance>): string[] {
  return report.checks.filter((c) => c.status === "fail").map((c) => `${c.id}: ${c.observed}`);
}

describe("problem-statement conformance matrix", () => {
  for (const scenario of SCENARIOS) {
    it(`every active check passes in ${scenario}`, () => {
      const report = evaluateConformance(bundleFor(scenario));
      expect(failing(report)).toEqual([]);
      expect(report.allActivePassed).toBe(true);
    });
  }

  it("marks the checks of scenarios that are not active as inactive, not as passing", () => {
    const report = evaluateConformance(bundleFor("base"));
    // A=3, B=4, C=5, D=1, E=4 scenario checks are inactive on the baseline.
    // G1 may be pass or inactive depending on how many patterns the engine
    // detects in the baseline snapshot — it must never be a failure.
    expect(
      report.checks.filter((c) => c.status === "inactive" && c.scope !== "always"),
    ).toHaveLength(17);
    expect(report.checks.filter((c) => c.scope === "always")).toHaveLength(7);
    expect(report.checks.find((c) => c.id === "G1")?.status).not.toBe("fail");
  });

  it("passes the pattern-coverage requirement once two pattern types were observed in the session", () => {
    const seen = new Set<string>();
    for (const scenario of SCENARIOS) {
      for (const p of patternTypesIn(bundleFor(scenario))) seen.add(p);
    }
    expect(seen.size).toBeGreaterThanOrEqual(2);

    const report = evaluateConformance(bundleFor("base"), { sessionPatterns: seen });
    const g1 = report.checks.find((c) => c.id === "G1");
    expect(g1?.status).toBe("pass");
    expect(g1?.observed).toContain("pattern types observed this session");
  });

  it("fails loudly when a stale feed is presented with high certainty", () => {
    const bundle = bundleFor("c");
    const gul = bundle.queue.find((r) => r.dmaId === "DMA-GUL-014");
    if (!gul) throw new Error("fixture missing DMA-GUL-014");
    gul.confidenceTier = "HIGH";

    const ids = failing(evaluateConformance(bundle));
    expect(ids.some((line) => line.startsWith("G3:"))).toBe(true);
    expect(ids.some((line) => line.startsWith("C5:"))).toBe(true);
  });

  it("fails loudly when an offline DMA loses its surfaced role gap", () => {
    const bundle = bundleFor("c");
    const mdp = bundle.queue.find((r) => r.dmaId === "DMA-MDP-007");
    if (!mdp) throw new Error("fixture missing DMA-MDP-007");
    mdp.roleGap = null;

    expect(failing(evaluateConformance(bundle)).some((line) => line.startsWith("C3:"))).toBe(true);
  });

  it("fails loudly when a low-confidence row is not routed to human review", () => {
    const bundle = bundleFor("b");
    const dhn = bundle.queue.find((r) => r.dmaId === "DMA-DHN-003");
    if (!dhn) throw new Error("fixture missing DMA-DHN-003");
    dhn.reviewRequired = false;

    expect(failing(evaluateConformance(bundle)).some((line) => line.startsWith("G4:"))).toBe(true);
  });

  it("fails loudly when a case moves past OPEN without an audit entry", () => {
    const bundle = bundleFor("base");
    const first = bundle.cases[0];
    if (!first) throw new Error("fixture has no cases");
    first.status = "ASSIGNED";
    // Remove any pre-existing audit entries for this case so the only signal is the transition.
    bundle.caseAudit = bundle.caseAudit.filter((a) => a.caseId !== first.caseId);

    expect(failing(evaluateConformance(bundle)).some((line) => line.startsWith("G6:"))).toBe(true);
  });
});
