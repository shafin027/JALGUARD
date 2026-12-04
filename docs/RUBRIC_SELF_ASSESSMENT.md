# Rubric Self-Assessment — Honest Scoring (team estimate)

Scored against the published NeuraHack rubric (100 points). This is the team's own estimate with
evidence links; judges may weight differently. "Before deploy" = current commit; "after deploy" =
once Vercel is live and the URL is submitted.

## Summary

| Dimension                             |  Weight | Before deploy | After deploy | Evidence                                                                                                                   |
| ------------------------------------- | ------: | ------------: | -----------: | -------------------------------------------------------------------------------------------------------------------------- |
| Intelligence & fusion                 |      25 |        **24** |           24 | 5 roles (R1–R5) + fusion policy; conformance matrix; trace visible per row                                                 |
| Operator app & case workflow          |      20 |        **19** |           19 | Queue + factors/trace, case workflow + audit + JSON export, topology + live OSM map, Bangla alert                          |
| Data ingest & scenarios               |      15 |        **15** |           15 | 6/6 invalid rejected + logged; quirks handled; 56-day labelled history; A–E verified through UI                            |
| Resilience & safe behavior            |      15 |        **15** |           15 | Per-DMA degraded mode, kill-switch fallback, review_required gating, wording guardrail tests, no auto-dispatch             |
| Deployment, observability, load       |      15 |        **12** |       **14** | health/metrics/log evidence + k6 (p95 22 ms, 0% errors); Docker authored but unexecuted (−1); Vercel not yet live (−2 now) |
| Documentation & problem understanding |      10 |        **10** |           10 | All §17 items + demo script + submission checklist + real-world/ML docs                                                    |
| **Total**                             | **100** |        **95** |       **97** |

Why not 100:

1. Docker compose path is authored but never executed on this machine (no Docker installed) — one
   point held back until a first `docker compose up --build` is recorded.
2. Vercel deployment itself is the team's remaining step; the deploy/observability row is already
   strong (load + metrics), so only 2 points are deferred rather than 15.
3. Model metrics are synthetic; the rubric rewards meaningful AI and honesty about limits, both
   argued in `docs/MODEL_CARD.md` / `docs/ML_EVALUATION.md` — but a judge may discount single-dataset
   evaluation by 1 point on transferability.

## Dimension detail

### Intelligence & fusion — 24/25

- Four rule roles + one trained model (R5), each with visible per-row contribution and summary.
- Fusion: agreement ↑, conflict → verification-first (`review_required`), artifact/heat/burst
  branches rule-owned, stale/offline penalties, rank freeze with timestamp, kill-switch fallback.
- ML added without violating safety: influence bounded ±0.08, capped ≤0.79 (never HIGH).
- Cross-validated: accuracy 0.9924 ± 0.0071, no over/underfitting (gap 0.0038), LODO 0.9927.
- Deduct 1: model trained on synthetic data only — transferability to field data unproven
  (documented, not hidden).

### Operator app & case workflow — 19/20

- Ranked queue with EV/IM/SLA/CR cells, evidence chips, confidence tier + caveat.
- Case workflow: assign → acknowledge → escalate/close, owner preserved, immutable audit, JSON export.
- Map: offline SVG topology (2 polygons/6 centroids/5 sites) **and live OpenStreetMap toggle** (tiles verified).
- Bangla alert card, role switcher, degraded banner.
- Deduct 1: auth is intentionally simplified (allowed by the statement) — judges may still prefer real roles.

### Data ingest & scenarios — 15/15

- `invalid_ingest.csv`: 6/6 rejected with field+reason, visible in UI.
- Quirks: `"null"` assignee, flags split, language-label distrust, Mirpur ambiguity, partial records.
- 448 generated rows labelled; originals untouched; `ground_truth_tag` isolated at type level + tested.
- Scenarios A–E replayed through the UI with expected labels (verified in the button audit).

### Resilience & safe behavior — 15/15

- Scenario C: stale rank freeze at 14:32Z, offline role gap, live DMA unaffected.
- Kill-switch → deterministic fallback + `FALLBACK` badges; DB-outage simulation works.
- `review_required` on every low-confidence row (live conformance check G4).
- Guardrail wording test blocks accusation terms in scenarios and UI files.
- No billing/service/valve automation anywhere; every dispatch is human-initiated.

### Deployment, observability, load — 12/15 (→14 after deploy)

- `/api/health` (dependencies + counts), `/api/metrics` (Prometheus), structured pino events captured.
- k6: 7,765 requests, p95 **22 ms**, 0% errors (before/after fix in `docs/LOAD_TEST.md`).
- Clean-clone run works with zero config (degraded-memory mode).
- Held back: Docker compose unexecuted (−1); Vercel URL not live yet (−2 until deploy).
- Note: Supabase-bound replay writes the full bundle (~5 s) — documented in the demo script;
  read paths are cached and fast.

### Documentation & problem understanding — 10/10

- Every §17 deliverable mapped in `docs/SUBMISSION_CHECKLIST.md`.
- `docs/DEMO_SCRIPT.md`, `ROLE_VALIDATION_EVIDENCE.md`, `OBSERVABILITY_EVIDENCE.md`, `MODEL_CARD.md`,
  `ML_EVALUATION.md`, `REAL_WORLD.md`, `DATA_NOTE.md`, `RESPONSIBLE_DESIGN.md`, `ARCHITECTURE.md`.

## Highest-risk judge questions (with prepared answers)

1. **"Is 99% accuracy real?"** → No claim of field accuracy: synthetic CV (documented), plus 7/7
   organiser-labelled events as correctness evidence; field calibration is roadmap step 5.
2. **"Why HIGH on healthy DMAs?"** → HIGH = confidence the DMA is **normal**; leak suspicions are
   capped ≤0.79 MED until field verification.
3. **"Does the model drive decisions?"** → It nudges suspicion confidence ±0.08 on physical-leak
   patterns only; rules and humans own artifacts, bursts, degraded feeds and dispatch.
4. **"What happens if Supabase/down or model dies?"** → Degraded-memory mode + fallback ranker,
   both demoed live and tested.
