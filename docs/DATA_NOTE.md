# Data Note — Augmentation, Assumptions & Limitations

## 1. Provided Baseline & Augmentation

- Starter files in `Data_Pack/samples/` provide 4 daily rows (`2025-11-28` to `2025-12-01`) for `DMA-GUL-014`, `DMA-DHN-003`, and `DMA-MDP-007`, and 1 daily row (`2025-12-01`) for `DMA-JTR-002`, `DMA-UTT-011`, `DMA-BRD-005`, `DMA-MOT-012`, and `DMA-MDP-019`.
- To enable meaningful multi-week temporal baselines (MAD z-score and 7-day CUSUM), `src/server/ingest/history-generator.ts` deterministically generates **56 days (8 weeks)** of historical rows prior to each DMA's earliest starter timestamp using a seeded Mulberry32 PRNG (`seed = 20261204`).
- **Provenance labeling:** Original `Data_Pack` rows are untouched (`generated = false`, `source = "baseline"` or `"scenario"`). Synthetic rows are explicitly tagged `generated = true`, `source = "generated"`, and `ground_truth_tag = null`.

## 2. Ingest Normalization & Quirk Handling

- `data_quality_flags` splits pipe-delimited CSV strings (`stale|estimated`) into validated arrays.
- `work_orders.assignee_role` converts literal `"null"` strings (`WO-9100`, `WO-9155`) to SQL `NULL`.
- `inflow_kl` is optional per schema: partial rows (`holdout_injection.csv`) are accepted with reduced confidence rather than dropped.
- `ground_truth_tag` is stored strictly for offline evaluation and excluded from `InferenceMetricInput` (`Omit<DmaMetricRecord, "groundTruthTag">`).
- `Scenario C` flag-only overlays retain the last known numeric metrics and original observation timestamps (`obs_ts`), applying flags at `applied_ts` without fabricating new observations.

## 3. Known Limitations

- **Synthetic Data:** All DMA IDs, flows, landmarks, and coordinates are synthetic; change is measured relative to each DMA's own baseline.
- **Incomplete Geography:** `dma_boundaries.geojson` covers 2 of 8 DMAs (`DMA-GUL-014`, `DMA-MDP-007`); the remaining 6 render on centroid coordinates.
- **Incomplete Gazetteer:** Reports referencing ambiguous names (`Mirpur` without `-10` / `-12`) or unknown landmarks are routed to `resolve_method = "review"` rather than guessed.
