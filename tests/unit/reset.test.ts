import { describe, expect, it } from "vitest";
import { replayScenarioInStore, toggleResilienceInStore } from "@/server/store/repository";

describe("demo reset semantics", () => {
  it("reset restores the baseline AND clears resilience switches", async () => {
    await toggleResilienceInStore({ modelDisabled: true, simulateDbOutage: true });

    const { bundle } = await replayScenarioInStore("reset");

    expect(bundle.systemState.activeScenario).toBe("base");
    expect(bundle.systemState.modelDisabled).toBe(false);
    expect(bundle.systemState.simulateDbOutage).toBe(false);
    expect(bundle.systemState.globalIngestStatus).toBe("ok");
  });

  it("a scenario replay keeps resilience switches unless reset is used", async () => {
    await toggleResilienceInStore({ modelDisabled: true });
    const { bundle } = await replayScenarioInStore("b");
    expect(bundle.systemState.modelDisabled).toBe(true);

    await replayScenarioInStore("reset");
  });
});
