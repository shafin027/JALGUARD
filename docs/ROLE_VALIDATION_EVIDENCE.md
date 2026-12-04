# Role Validation Evidence — All Five Intelligence Roles

Captured from the running platform on 2026-12-04 (production build, live Supabase backend).
Every number below is reproducible with the commands shown.

---

## 1. Live fusion trace — DMA-GUL-014, rank #1 (baseline)

```json
"dmaId": "DMA-GUL-014",
"patterns": ["physical_loss_uplift", "hydraulic_stress"],
"confidence": 0.79,
"confidenceTier": "MED",
"evidence": [
  "R5 ML P(leak onset)=1.00 · r5-logreg-v1",
  "NF 21.5 vs 18.2 (+18.1%)",
  "loss 35→72 kL/d",
  "RPT-1001·1002·1003 (3 raw / 2 unique, 1 dup)",
  "PE-4401 medium · 142 kPa",
  "WO-8831 suspected_leak (13d · SLA 36h)"
],
"roleContributions": [
  { "roleId": "R1", "score": 0.70, "summary": "Night-flow uplift +18.1% (MAD z=9.43, CUSUM=15.07)" },
  { "roleId": "R2", "score": 0.72, "summary": "1 pressure event(s), 1 active WO(s)" },
  { "roleId": "R3", "score": 0.55, "summary": "3 report(s) normalized to 2 unique cluster(s)" },
  { "roleId": "R4", "score": 0.76, "summary": "Dispatchable tonight via CREW-N1 ✓ avail (2/2 cap) · clinic 147 m" },
  { "roleId": "R5", "score": 1.00, "summary": "P(leak onset)=1.00 · r5-logreg-v1 · 5 temporal features" }
]
```

Reproduce: `curl -s http://localhost:3000/api/queue | jq '.queue[0]'`

## 2. R1 · Temporal / NRW Sentinel

| Check                      | Evidence                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Leak onset detected        | NF 21.5 vs baseline 18.2 kL/h = **+18.1%**, MAD z = **9.43**, CUSUM = **15.07**, apparent loss 35 → 72 kL/d            |
| Billing artifact separated | Scenario A replays JTR-002: metered +37% with flat inflow/NF → `billing_artifact`, confidence **0.15**, not top-ranked |
| Demand surge separated     | MDP-007 11-29 (`heat_demand_surge`): metered & inflow rise together, NF flat                                           |
| History extended           | **448 generated rows** (`generated=true`) alongside **17 original rows**, originals untouched                          |

Tests: `tests/integration/scenarios.test.ts` (A, baseline), `tests/unit/ingest.test.ts` (history labelling).

## 3. R2 · Hydraulic / Stress Analyst

| Check                 | Evidence                                                                                              |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| Pressure event weight | PE-4401 medium 142 kPa still open (no `ts_end`)                                                       |
| SLA urgency           | WO-8831 open 13 days, 36h SLA remaining                                                               |
| Feed status           | Scenario C: GUL-014 `stale` (frozen 14:32Z), MDP-007 `offline` + role gap, DHN-003 `live`             |
| Partial records       | Holdout rows with missing `inflow_kl` accepted, confidence reduced (`missingInflowConfidencePenalty`) |

## 4. R3 · Citizen Signal NLP

| Check                | Evidence                                                                                                           |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Cross-language dedup | Scenario B: **10 raw → 6 unique**; RPT-B-0003 (EN) merged with RPT-B-0001 (BN) via bilingual lexicon + cosine 0.82 |
| Gazetteer resolution | 3 reports without `dma_id_hint` resolved via `landmark_gazetteer`                                                  |
| Distrusts labels     | RPT-1010 (Banglish) labelled `en` — detected as `banglish`                                                         |
| Ambiguity flagged    | Bare "Mirpur" → `review`, never guessed                                                                            |
| Burst conflict       | Report burst + flat SCADA → `review_required`, conf 0.41, verification-first                                       |

## 5. R4 · Impact & Constraint Ranker

| Check              | Evidence                                                                                    |
| ------------------ | ------------------------------------------------------------------------------------------- |
| Explicit factors   | Every row: EV · IM · SLA · CR cells (0–5), visible in UI                                    |
| Crew constraints   | CREW-N1 (acoustic, 2 jobs) vs CREW-N2 busy vs day crews `off_shift`; 2 dispatchable tonight |
| Critical sites     | Clinic 147 m from GUL-014 centroid; 5 sites weighted                                        |
| Artifact exclusion | `billing_artifact` rows are unranked (`rank: null`), score 0.08                             |

## 6. R5 · Trained ML Leak-Onset Scorer

| Check                     | Evidence                                                                                        |
| ------------------------- | ----------------------------------------------------------------------------------------------- |
| Trained artifact          | `r5-logreg-v1` — logistic regression, 5 temporal features, weights in `src/lib/risk-model.json` |
| Organizer-labelled events | **7/7** through the deployed inference path (`docs/offline_validation_results.json`)            |
| Hard negatives            | heat surge p=0.005 · billing artifact p=0.000 · JTR-A p=0.007                                   |
| Bounded influence         | ±0.08 confidence, physical-leak patterns only, **capped ≤0.79 (never HIGH)**                    |
| Fallback tested           | Missing/malformed artifact → `status: "fallback"`, heuristic probability, queue continues       |

Full card: `docs/MODEL_CARD.md` · reproduce: `npm run train && npm run eval:model`

## 7. Validation approach (offline, never feeds ranking)

1. **Holdout self-test** — organiser's two labelled cases: BRD-005 (+67.1%) flagged, UTT-011 (−0.9%) clean. **2/2**.
2. **Labelled-event evaluation** — every organiser ground-truth event: **7/7**.
3. **Ground-truth isolation test** — mutating all `ground_truth_tag` values leaves rankings identical.
4. **Conformance matrix** — 18 live problem-statement checks in the UI (Accuracy section).
5. **Guardrail wording test** — forbidden accusation strings absent across all scenarios and UI files.

Honest scope: the labelled set is tiny and synthetic. These prove **correctness**, not field accuracy.
See `docs/REAL_WORLD.md §8` for what a real pilot must add (hundreds of labelled incidents,
precision/recall curves, calibration, drift monitoring).
