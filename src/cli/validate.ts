import { readDataPackFile } from "../server/ingest/csv";
import { loadBaselineFromDataPack, parseDmaMetricsCsv } from "../server/ingest/loader";
import { runHoldoutSelfTest } from "../server/replay/scenarios";

const base = loadBaselineFromDataPack();
const validIds = new Set(base.dmas.map((d) => d.dmaId));
const invalidRes = parseDmaMetricsCsv({
  csvText: readDataPackFile("samples", "invalid_ingest.csv"),
  fileName: "samples/invalid_ingest.csv",
  validDmaIds: validIds,
  source: "baseline",
});

console.log(
  `Validated invalid_ingest.csv: ${invalidRes.rejects.length} rejected, ${invalidRes.accepted.length} accepted.`,
);
for (const r of invalidRes.rejects) {
  console.log(`  Row ${r.rowIndex} [${r.field}]: ${r.reason}`);
}

const holdout = runHoldoutSelfTest();
console.log(`Holdout self-test passed: ${holdout.allPassed}`);
if (invalidRes.rejects.length !== 6 || !holdout.allPassed) {
  process.exit(1);
}
