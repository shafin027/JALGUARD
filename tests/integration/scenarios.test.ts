import { describe, expect, it } from "vitest";
import {
  applyScenarioToBundle,
  buildBaselineBundle,
  runHoldoutSelfTest,
} from "@/server/replay/scenarios";
import {
  replayScenarioInStore,
  toggleResilienceInStore,
  transitionCaseInStore,
} from "@/server/store/repository";

describe("Scenarios A-E, Holdout, Resilience & Case Workflow Integration", () => {
  it("Scenario Baseline: prioritizes DMA-GUL-014 at #1 with CREW-N1 available", () => {
    const base = buildBaselineBundle();
    const top = base.queue[0];
    expect(top?.dmaId).toBe("DMA-GUL-014");
    expect(top?.rank).toBe(1);
    expect(top?.dispatchableTonight).toBe(true);
    expect(top?.crewSummary).toContain("CREW-N1");
  });

  it("Scenario A: classifies DMA-JTR-002 billing spike as artifact with lowered confidence", () => {
    const scA = applyScenarioToBundle("a");
    const jtr = scA.queue.find((q) => q.dmaId === "DMA-JTR-002");
    expect(jtr?.patterns).toContain("billing_artifact");
    expect(jtr?.confidence).toBeLessThanOrEqual(0.2);
    expect(scA.queue[0]?.dmaId).not.toBe("DMA-JTR-002");
  });

  it("Scenario B: deduplicates report flood (10 raw -> 6 unique), resolves gazetteer, emits review_required", () => {
    const scB = applyScenarioToBundle("b");
    const dhn = scB.queue.find((q) => q.dmaId === "DMA-DHN-003");
    const burstReports = scB.reports.filter(
      (r) => r.source === "scenario" && r.dmaResolved === "DMA-DHN-003",
    );
    expect(burstReports).toHaveLength(10);
    expect(new Set(burstReports.map((r) => r.dupGroup)).size).toBe(6);
    expect(burstReports.filter((r) => r.resolveMethod === "gazetteer")).toHaveLength(3);
    expect(dhn?.reviewRequired).toBe(true);
    expect(dhn?.confidence).toBeLessThanOrEqual(0.45);
    expect(dhn?.patternLabel.toLowerCase()).toContain("verification-first");
  });

  it("Scenario C: preserves last-good obsTs on stale GUL-014, surfaces MDP-007 role gap, keeps DHN-003 live", () => {
    const scC = applyScenarioToBundle("c");
    expect(scC.systemState.globalIngestStatus).toBe("degraded");

    const gul = scC.queue.find((q) => q.dmaId === "DMA-GUL-014");
    const mdp = scC.queue.find((q) => q.dmaId === "DMA-MDP-007");
    const dhn = scC.queue.find((q) => q.dmaId === "DMA-DHN-003");

    expect(gul?.feedStatus).toBe("stale");
    expect(gul?.frozenAt).toBe("2025-12-01T14:32:00Z");
    expect(gul?.confidence).toBeLessThan(0.7);
    expect(gul?.caveat).toContain("14:32Z");

    expect(mdp?.feedStatus).toBe("offline");
    expect(mdp?.reviewRequired).toBe(true);
    expect(mdp?.roleGap).toContain("offline");

    expect(dhn?.feedStatus).toBe("live");
    expect(dhn?.confidence).toBeGreaterThanOrEqual(0.85);
  });

  it("Scenario D: reports both physical_loss_uplift and heat_demand_surge simultaneously on MDP-007", () => {
    const scD = applyScenarioToBundle("d");
    const mdp = scD.queue.find((q) => q.dmaId === "DMA-MDP-007");
    expect(mdp?.patterns).toContain("physical_loss_uplift");
    expect(mdp?.patterns).toContain("heat_demand_surge");
  });

  it("Scenario E: closes WO-8831 preserving owner, logs audit, normalizes GUL-014 rank", () => {
    const scE = applyScenarioToBundle("e");
    const wo = scE.workOrders.find((w) => w.woId === "WO-8831");
    expect(wo?.status).toBe("closed");
    expect(wo?.assigneeRole).toBe("crew_lead_night");
    expect(wo?.resolutionCode).toBe("leak_repaired");

    const gul = scE.queue.find((q) => q.dmaId === "DMA-GUL-014");
    expect(gul?.patterns).toContain("within_baseline");
    expect(scE.queue[0]?.dmaId).not.toBe("DMA-GUL-014");
  });

  it("Holdout self-test: flags BRD-005 physical loss (partial record) and passes UTT-011 negative control", () => {
    const holdout = runHoldoutSelfTest();
    expect(holdout.allPassed).toBe(true);
    const brd = holdout.results.find((r) => r.dmaId === "DMA-BRD-005");
    const utt = holdout.results.find((r) => r.dmaId === "DMA-UTT-011");
    expect(brd?.flaggedSuspectedLoss).toBe(true);
    expect(brd?.inflowMissing).toBe(true);
    expect(utt?.flaggedSuspectedLoss).toBe(false);
  });

  it("Case transition & resilience kill-switch update audit trail and fallback mode cleanly", async () => {
    await replayScenarioInStore("reset");
    const assigned = await transitionCaseInStore({
      caseId: "CASE-2025-1201-GUL-014",
      action: "assign",
      actorRole: "coordinator",
      actorName: "Control Room Coordinator",
      crewId: "CREW-N1",
    });
    expect(assigned.updatedCase.status).toBe("ASSIGNED");
    expect(assigned.auditEntry.action).toBe("ASSIGN");

    const killed = await toggleResilienceInStore({ modelDisabled: true });
    expect(killed.bundle.queue.every((q) => q.fallbackMode && q.reviewRequired)).toBe(true);

    await toggleResilienceInStore({ modelDisabled: false });
    await replayScenarioInStore("reset");
  });
});
