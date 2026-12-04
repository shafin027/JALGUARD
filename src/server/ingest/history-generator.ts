import type { DmaMetricRecord } from "@/lib/types";

function createMulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates an 8-week (56-day) deterministic historical baseline prior to each DMA's
 * earliest Data_Pack timestamp. Original Data_Pack rows remain untouched and every
 * synthetic row is flagged `generated = true`, `source = "generated"`.
 */
export function generateExtendedHistory(
  baselineMetrics: DmaMetricRecord[],
  days = 56,
  seed = 20261204,
): DmaMetricRecord[] {
  const rng = createMulberry32(seed);
  const earliestByDma = new Map<string, DmaMetricRecord>();

  for (const row of baselineMetrics) {
    const existing = earliestByDma.get(row.dmaId);
    if (!existing || Date.parse(row.ts) < Date.parse(existing.ts)) {
      earliestByDma.set(row.dmaId, row);
    }
  }

  const generatedRows: DmaMetricRecord[] = [];
  const DAY_MS = 24 * 60 * 60 * 1000;

  for (const [dmaId, anchor] of earliestByDma.entries()) {
    const anchorMs = Date.parse(anchor.ts);
    const baseMetered = anchor.meteredConsumptionKl;
    const baseNightFlow = anchor.nightFlowKlH;
    const baseInflow = anchor.inflowKl ?? Math.round((baseMetered + 15) * 10) / 10;
    const baseLoss = Math.max(4, baseInflow - baseMetered);

    for (let offset = days; offset >= 1; offset--) {
      const tsIso = new Date(anchorMs - offset * DAY_MS).toISOString().replace(".000Z", "Z");
      const dayOfWeek = new Date(tsIso).getUTCDay();
      const weekendFactor = dayOfWeek === 5 || dayOfWeek === 6 ? 1.02 : 0.99;
      const noiseA = (rng() - 0.5) * 0.03;
      const noiseB = (rng() - 0.5) * 0.03;

      const metered = Number((baseMetered * weekendFactor * (1 + noiseA)).toFixed(1));
      const loss = Number((baseLoss * (1 + (rng() - 0.5) * 0.12)).toFixed(1));
      let inflow = Number((metered + loss).toFixed(1));
      let nightFlow = Number((baseNightFlow * (1 + noiseB)).toFixed(1));

      // Enforce sanity invariant: night_flow_kl_h < inflow_kl / 24
      const maxSafeNightFlow = Number((inflow / 24 - 0.2).toFixed(1));
      if (nightFlow >= maxSafeNightFlow) {
        nightFlow = Math.max(1.0, maxSafeNightFlow);
      }
      if (inflow <= metered) {
        inflow = Number((metered + 5).toFixed(1));
      }

      generatedRows.push({
        dmaId,
        ts: tsIso,
        obsTs: tsIso,
        appliedTs: tsIso,
        meteredConsumptionKl: metered,
        nightFlowKlH: nightFlow,
        inflowKl: inflow,
        dataQualityFlags: ["ok"],
        source: "generated",
        generated: true,
        groundTruthTag: null,
      });
    }
  }

  return generatedRows;
}
