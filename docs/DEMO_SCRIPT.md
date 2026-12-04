# Demo Script — 7 Minutes, Judge-Ready

Assumes: `npm run dev` (or the deployed URL) is running and the Accuracy panel is reachable.
Judge picks **Scenario B or C** — both are fully rehearsed below. Reset between runs:
`npm run replay reset` or the Reset button.

---

## 0. Opening (30 s)

> "JalGuard is an advisory command platform for municipal water loss. Five intelligence roles —
> temporal statistics, hydraulic/feed health, multilingual citizen NLP, a constrained ranker, and
> a trained model — feed one fusion policy. Every recommendation shows its evidence and its
> uncertainty, and a human owns every dispatch."

Point at the header: `INGEST LIVE · 8 DMAs · SUPABASE REST` and nav: Queue · Case · Fusion · Signals · Quarantine · Accuracy · Runbook.

## 1. Baseline queue (60 s)

- Rank #1 **DMA-GUL-014** — open the row.
  - Patterns: _Night-flow uplift + report cluster_.
  - Evidence chips: `+18.1% NF`, `loss 35→72`, `3 reports (2 unique)`, `WO-8831 open 13d`, `clinic 147 m`.
  - Factor cells EV/IM/SLA/CR **and** the R1–R5 trace: MAD **z 9.43**, CUSUM **15.07**, R5 **P=1.00**.
  - Confidence **0.79 MED** — say why: "suspected loss, needs verification — we cap this below HIGH
    until a crew confirms. The model is not allowed to create certainty."
- Note `DMA-JTR-002` and `DMA-DHN-003`: `within_baseline` at 0.90 HIGH — "HIGH here means HIGH
  confidence that the DMA is **normal**, not high leak confidence."

## 2. Scenario B — report flood (90 s) ← judge may pick this

Click **Replay B** (Queue section) or `npm run replay B`.

> **Timing note:** in Supabase mode a replay rewrites the demo snapshot and takes **≈5 s**; the
> scenario buttons disable while it works. Wait for the badge to appear — do not double-click.
> In local degraded-memory mode (`npm start` without env), replays are instant.

Expected:

- `DMA-DHN-003` jumps up the queue as **Report flood — verification-first**.
- Badge `review_required`, confidence **0.41**.
- Evidence: `10 raw → 6 unique`, gazetteer-resolved reports, **SCADA flat**.
- Say: "Ten reports in 18 minutes. The street says leak; the sensors say nothing. We neither ignore
  the crowd nor trust it — dedup, resolve the landmarks, and send a verification step, not an
  excavator."

## 3. Scenario C — stale pressure (90 s) ← or this

Click **Replay C**.

Expected:

- Banner: `GLOBAL INGEST: DEGRADED`.
- `DMA-GUL-014`: feed **stale**, **rank frozen at 14:32Z**, confidence 0.56, caveat visible.
- `DMA-MDP-007`: feed **offline**, **role gap surfaced**, `review_required`.
- `DMA-DHN-003`: **live**, 0.90 — the contrast proves per-DMA degradation, not a global freeze.
- Say: "A stale sensor must not silently keep asserting. We freeze the rank at the last good
  timestamp and lower confidence; an offline sensor degrades its role and says so."

## 4. Case workflow + audit (60 s)

Case section → `CASE-2025-1201-GUL-014`:

1. **Assign crew** → CREW-N1 (2-job acoustic cap, only available night crew).
2. **Acknowledge** → SLA clock running.
3. **Escalate** or **Close** (resolution code) — each appends an audit line with UTC timestamp.
   Say: "No auto-dispatch exists. Every transition is human, attributed, and auditable."

## 5. Quarantine (30 s)

Signals section → **Run invalid ingest**: `6/6 INVALID ROWS QUARANTINED`, each with file, row,
field and reason. Say: "Bad data is rejected and logged, not silently cleaned."

## 6. Accuracy & model card (60 s)

Accuracy section:

- Conformance matrix: `7/7 ACTIVE CHECKS PASS` (checks go ACTIVE as scenarios replay).
- Holdout: **2/2** — BRD-005 +67% flagged, UTT-011 control clean.
- Model card: `r5-logreg-v1`, weights, synthetic test metrics, **honest** caveat, and the
  stronger labelled-event run: **7/7** (`npm run eval:model`).
- Say: "We separate capability from accuracy claims: synthetic test score measures separability;
  seven organiser-labelled events prove the pipeline. Field calibration is explicitly future work."

## 7. Resilience (45 s)

Queue section → **Model kill-switch** ON:

- Every row flips to fallback ranker + `review_required` + `FALLBACK` badge.
  Toggle OFF → normal ranking returns.
  Say: "If the intelligence service dies, the platform degrades to a deterministic SLA ranker and
  tells the operator. It never keeps pretending."

## 8. Map + observability (30 s)

Signals section: Ward topology — 2 GeoJSON polygons (GUL-014, MDP-007), 6 centroids, 5 critical
sites. Toggle **LIVE OSM** for real OpenStreetMap tiles in Dhaka (markers reuse the grayscale
status encoding; click a marker for pattern + confidence). Toggle back to TOPOLOGY if the venue
network blocks tile servers — the offline view is the fallback. Runbook section: `/api/health`,
`/api/metrics`, load-test results (p95 22 ms, 0% errors).

## 9. Closing (20 s)

> "Advisory by design: no billing changes, no valve control, no accusations. Suspected loss, needs
> verification. That's the product."

## Reset for the next judge

`npm run replay reset` (or Reset button) → baseline restored; queue #1 is GUL-014 again.
