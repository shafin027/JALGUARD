# Model Card — R5 Trained Leak-Onset Scorer

**Version:** `r5-logreg-v1` · **Artifact:** `src/lib/risk-model.json` (committed) ·
**Inference:** `src/server/intel/r5-ml.ts` · **Training:** `src/cli/train.ts` (`npm run train`) ·
**Evaluation:** `src/cli/eval-model.ts` (`npm run eval:model`)

---

## 1. What this model is

A **logistic-regression classifier** that estimates P(night-flow leak onset) from five temporal
features. Trained entirely in TypeScript so the pipeline is deterministic, CPU-trivial, and
reproducible with `npm run train` (800 full-batch epochs, L2 = 1e-3, seeded split).

It is **R5 of the fusion ensemble**, not a replacement for the rule roles:

| Role                       | Owns                                                                           |
| -------------------------- | ------------------------------------------------------------------------------ |
| R1 Temporal / NRW Sentinel | baseline, MAD z, CUSUM, artifact/demand classification rules                   |
| R2 Hydraulic / Stress      | pressure events, feed status, WO/SLA                                           |
| R3 Citizen NLP             | BN/EN/Banglish dedup, gazetteer, burst                                         |
| R4 Impact Ranker           | constrained prioritisation                                                     |
| **R5 (this model)**        | **P(leak onset) from the temporal signature — a learned second opinion on R1** |

### Features (5)

`nfUpliftPct` (night flow vs 28-day median), `madZ` (robust z), `cusum` (5-day positive drift),
`lossWideningPct` (apparent loss vs 28-day median), `meteredUpliftPct` (metered vs median —
**negative** weight, correctly treating demand as non-leak evidence).

Weights are stored in the artifact and displayed live in the Accuracy panel (`/api/model`).

## 2. Training data — and what it does not prove

- Source rows: Data_Pack **generated 56-day history + original sample rows only**.
  **Scenario and holdout rows never enter training** (enforced by `source` filter).
- Positives: organizer `physical_leak_onset` tags + **seeded augmentation** on clean days
  (25% of days, 8–25% multiplicative night-flow onset, inflow raised physically consistently so
  apparent loss widens, measurement-noise jitter ±6% on features). Seed = `20261204`.
- Negatives: clean generated days + hard negatives (heat surge, billing artifact) with the same jitter.
- 409 training days → 524 samples (118 pos / 406 neg), 80/20 seeded split.

**Synthetic test metrics (held-out split): n=105 · accuracy 1.00 · precision 1.00 · recall 1.00 · F1 1.00.**
Read this honestly: the generated history is smooth and the augmented onsets are clearly separated,
so a perfect score measures **pipeline correctness and separability**, not field accuracy.

## 3. Labelled-event evaluation (the stronger evidence)

`npm run eval:model` scores every organizer-labelled event in the Data_Pack through the
**deployed inference path** (R1 assessment → feature mapping → model):

| Event                                        | Expectation | P(leak) | Result |
| -------------------------------------------- | ----------- | ------- | ------ |
| GUL-014 12-01 (tag `physical_leak_onset`)    | leak        | 1.000   | PASS   |
| MDP-007 11-30 (tag `physical_leak_onset`)    | leak        | 1.000   | PASS   |
| BRD-005 holdout (+67%)                       | leak        | 1.000   | PASS   |
| MDP-007 11-29 (tag `heat_demand_surge`)      | no leak     | 0.005   | PASS   |
| DHN-003 11-30 (tag `billing_batch_artifact`) | no leak     | 0.000   | PASS   |
| JTR-002 scenario-A overlay (billing)         | no leak     | 0.007   | PASS   |
| UTT-011 holdout (−0.9%)                      | no leak     | 0.004   | PASS   |

**7/7.** n is tiny (one Data_Pack) — this is correctness evidence, not an accuracy estimate.

## 3b. Cross-validated evaluation (`npm run eval:ml`)

| Check                                         | Result                                                |
| --------------------------------------------- | ----------------------------------------------------- |
| 5-fold CV accuracy                            | **0.9924 ± 0.0071**                                   |
| Precision / Recall                            | 0.9923 / 0.9721                                       |
| AUC / Brier                                   | 0.9997 / 0.0043                                       |
| Train accuracy                                | 0.9962 → gap 0.0038 → **no overfitting evidence**     |
| Underfitting                                  | none (train accuracy ≥ 0.85)                          |
| Leave-one-DMA-out                             | **0.9927 ± 0.0145** (generalises to unseen districts) |
| Rule baseline (`madZ ≥ 4` or NF uplift ≥ 12%) | 0.9637                                                |
| Always-negative base rate                     | 0.7748                                                |

Full report: `docs/ML_EVALUATION.md` + `docs/ml_evaluation_results.json` (learning curve,
calibration bins, per-DMA results). This audit answers the over/underfitting question with
cross-validation rather than a single split.

## 4. Deliberate limits

1. **Calibration.** Probabilities saturate near 0/1 on separable synthetic data. They are treated
   as **evidence scores**, not real-world probabilities. Fusion bounds the model's influence to
   **±0.08 confidence**, applies it only to physical-leak patterns, and **caps the result below
   HIGH tier (≤0.79)** — an unverified suspicion can never become HIGH confidence, even when the
   model is maximally confident.
2. **No artifact/burst influence.** The model cannot raise confidence on billing artifacts,
   report-burst conflicts, stale/offline feeds, or partial records — those branches stay
   rule-owned and are covered by guardrail tests.
3. **Fallback required and implemented.** If the artifact is missing/malformed, `scoreRisk`
   returns `status: "fallback"` with a heuristic probability; R5 appears as a degraded role and
   the queue keeps ranking. Tested in `tests/unit/model.test.ts`.
4. **No real utility data.** Real validation needs hundreds of labelled incidents,
   precision/recall per pattern, calibration curves and drift monitoring — roadmap step 5 in
   `docs/REAL_WORLD.md`.

## 5. Reproduce

```bash
npm run train       # retrain artifact (deterministic; rewrites src/lib/risk-model.json)
npm run eval:model  # 7 labelled events through the inference path
npm test            # unit tests: structure, separation, determinism, fallback, R1 mapping
```
