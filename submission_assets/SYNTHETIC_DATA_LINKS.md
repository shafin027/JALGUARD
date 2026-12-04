# JALGUARD — Synthetic Data Links & Provenance Inventory

**Repository:** `https://github.com/shafin027/JALGUARD` (`main` branch)  
**Strict Data Governance:**
1. Original `Data_Pack` rows are unmodified (`generated = false`, `source = "baseline"` or `"scenario"`).
2. All team-generated historical augmentation rows are explicitly tagged `generated = true`, `source = "generated"`, and `ground_truth_tag = null`.
3. Offline validation tags (`ground_truth_tag`) are excluded at compile time from all inference and ranking pipelines (`Omit<DmaMetricRecord, "groundTruthTag">`).

---

## 1. Exported Synthetic Dataset (Directly Inside This Folder)

- **56-Day Generated Baseline History CSV (`448` rows across 8 DMAs, `seed = 20261204`, `generated = true`):**
  - Local file: [`synthetic_extended_history_56d.csv`](./synthetic_extended_history_56d.csv)
  - GitHub link: `https://github.com/shafin027/JALGUARD/blob/main/submission_assets/synthetic_extended_history_56d.csv`
  - Raw download URL: `https://raw.githubusercontent.com/shafin027/JALGUARD/main/submission_assets/synthetic_extended_history_56d.csv`

---

## 2. Deterministic Generator & ML Training Augmentation Code

- **56-Day Baseline History Generator (`Mulberry32` PRNG, `seed = 20261204`):**
  - Local: [`src/server/ingest/history-generator.ts`](../src/server/ingest/history-generator.ts)
  - GitHub: `https://github.com/shafin027/JALGUARD/blob/main/src/server/ingest/history-generator.ts`
- **R5 Synthetic Leak-Onset Augmentation Dataset (`409` days, `118` positives, `406` negatives, `seed = 20261204`):**
  - Local: [`src/server/training/r5-dataset.ts`](../src/server/training/r5-dataset.ts)
  - GitHub: `https://github.com/shafin027/JALGUARD/blob/main/src/server/training/r5-dataset.ts`
- **Trained Model Artifact (`r5-logreg-v1`):**
  - Local: [`src/lib/risk-model.json`](../src/lib/risk-model.json)
  - GitHub: `https://github.com/shafin027/JALGUARD/blob/main/src/lib/risk-model.json`
- **Documentation & Limitations Note:**
  - Local: [`docs/DATA_NOTE.md`](../docs/DATA_NOTE.md) & [`docs/MODEL_CARD.md`](../docs/MODEL_CARD.md)
  - GitHub: `https://github.com/shafin027/JALGUARD/blob/main/docs/DATA_NOTE.md`

---

## 3. Organizer Synthetic `Data_Pack` Files (Unmodified Reference Set)

- **Folder Tree (GitHub):** `https://github.com/shafin027/JALGUARD/tree/main/Data_Pack`
- **Baseline Samples (`Data_Pack/samples/`):**
  - `dma_master.csv`: `https://github.com/shafin027/JALGUARD/blob/main/Data_Pack/samples/dma_master.csv`
  - `dma_metrics.csv`: `https://github.com/shafin027/JALGUARD/blob/main/Data_Pack/samples/dma_metrics.csv`
  - `citizen_reports.csv`: `https://github.com/shafin027/JALGUARD/blob/main/Data_Pack/samples/citizen_reports.csv`
  - `crews.csv`: `https://github.com/shafin027/JALGUARD/blob/main/Data_Pack/samples/crews.csv`
  - `critical_sites.csv`: `https://github.com/shafin027/JALGUARD/blob/main/Data_Pack/samples/critical_sites.csv`
  - `landmark_gazetteer.csv`: `https://github.com/shafin027/JALGUARD/blob/main/Data_Pack/samples/landmark_gazetteer.csv`
  - `pressure_events.csv`: `https://github.com/shafin027/JALGUARD/blob/main/Data_Pack/samples/pressure_events.csv`
  - `work_orders.csv`: `https://github.com/shafin027/JALGUARD/blob/main/Data_Pack/samples/work_orders.csv`
  - `dma_boundaries.geojson`: `https://github.com/shafin027/JALGUARD/blob/main/Data_Pack/samples/dma_boundaries.geojson`
  - `invalid_ingest.csv` (`6/6` quarantined rejects): `https://github.com/shafin027/JALGUARD/blob/main/Data_Pack/samples/invalid_ingest.csv`
  - `holdout_injection.csv` (offline holdout validation): `https://github.com/shafin027/JALGUARD/blob/main/Data_Pack/samples/holdout_injection.csv`
- **Scenario Replays A–E (`Data_Pack/scenarios/`):**
  - Scenario A (Billing Spike): `https://github.com/shafin027/JALGUARD/tree/main/Data_Pack/scenarios/scenario_a_billing_spike`
  - Scenario B (Report Flood): `https://github.com/shafin027/JALGUARD/tree/main/Data_Pack/scenarios/scenario_b_report_flood`
  - Scenario C (Stale Pressure Feed): `https://github.com/shafin027/JALGUARD/tree/main/Data_Pack/scenarios/scenario_c_stale_pressure`
  - Scenario D (Combined Heat + Leak Stress): `https://github.com/shafin027/JALGUARD/tree/main/Data_Pack/scenarios/scenario_d_combined_stress`
  - Scenario E (Work Order Closure): `https://github.com/shafin027/JALGUARD/tree/main/Data_Pack/scenarios/scenario_e_case_closure`
- **Schemas (`Data_Pack/schemas/`):** `https://github.com/shafin027/JALGUARD/tree/main/Data_Pack/schemas`

---

## 4. Live API Endpoints for Synthetic & Runtime Inspection

- `GET /api/dmas/[id]` — Live recent metrics (strip `groundTruthTag`) + `obs_ts` / `applied_ts` + `generated` flag
- `GET /api/holdout` — Runs offline holdout self-test (`DMA-BRD-005`, `DMA-UTT-011`)
- `POST /api/ingest` — Validates & quarantines corrupted CSV rows (`invalid_ingest.csv`)
- `GET /api/metrics` & `GET /api/health` — Live Prometheus counters, DB schema counts, and backend status
