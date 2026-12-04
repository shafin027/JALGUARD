import { loadLocalEnv } from "./env";
loadLocalEnv();

import { readDataPackFile } from "../server/ingest/csv";
import { parseDmaMetricsCsv } from "../server/ingest/loader";
import { applyScenarioToBundle, runHoldoutSelfTest } from "../server/replay/scenarios";
import { inspectBackendHealth, replayScenarioInStore } from "../server/store/repository";

async function main() {
  const health = await inspectBackendHealth();
  console.log("Backend health:", JSON.stringify(health, null, 2));

  const res = await replayScenarioInStore("base");
  console.log(
    `Seeded baseline (${res.health.backendMode}): ${res.bundle.dmas.length} DMAs, ${res.bundle.metrics.length} metric rows (${res.bundle.metrics.filter((m) => m.generated).length} generated=true), ${res.bundle.ingestRejects.length} quarantined rejects.`,
  );

  const holdout = runHoldoutSelfTest();
  console.log("Holdout self-test:", JSON.stringify(holdout, null, 2));

  const validIds = new Set(res.bundle.dmas.map((d) => d.dmaId));
  const invalidCheck = parseDmaMetricsCsv({
    csvText: readDataPackFile("samples", "invalid_ingest.csv"),
    fileName: "samples/invalid_ingest.csv",
    validDmaIds: validIds,
    source: "baseline",
  });
  console.log(`invalid_ingest.csv rejects: ${invalidCheck.rejects.length}/6`);

  const scB = applyScenarioToBundle("b");
  console.log(
    "Scenario B DHN-003:",
    JSON.stringify(scB.queue.find((q) => q.dmaId === "DMA-DHN-003")),
  );
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
