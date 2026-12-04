import { loadLocalEnv } from "./env";
loadLocalEnv();

import { loadLocalEnv } from "./env";
loadLocalEnv();

import type { ScenarioId } from "../lib/types";
import { replayScenarioInStore } from "../server/store/repository";

async function main() {
  const arg = (process.argv[2] ?? "base").toLowerCase();
  const valid = new Set(["base", "a", "b", "c", "d", "e", "reset"]);
  if (!valid.has(arg)) {
    console.error(`Usage: npm run replay <base|a|b|c|d|e|reset> (got "${arg}")`);
    process.exit(1);
  }
  const { bundle, health } = await replayScenarioInStore(arg as ScenarioId | "reset");
  console.log(`Replay [${bundle.systemState.activeScenario}] complete (backend=${health.backendMode}).`);
  for (const row of bundle.queue) {
    console.log(
      `  #${row.rank ?? "-"} ${row.dmaId} | ${row.patternLabel} | conf=${row.confidence} | review=${row.reviewRequired} | feed=${row.feedStatus}`,
    );
  }
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
