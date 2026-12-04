# JALGUARD — Slide Deck & Epic Speaking Script (English)

**Deck:** `JalGuard_Presentation.pptx` — 12 slides, 13.33 × 7.5", monochrome editorial style, native shapes only.
**Regenerate:** `NODE_PATH="$(npm root -g)" node scripts/build-presentation.cjs`
**Bangla delivery script:** `presentation.md` (existing, Bengali — use either script; the deck is English for judges).
**Demo runbook:** `docs/DEMO_SCRIPT.md` · **Rubric:** `docs/RUBRIC_SELF_ASSESSMENT.md`

Design language = the product's own: paper `#F2F2F2`, ink `#111111`, one signal red `#B3261E`
reserved for the number that matters. Titles in Courier New, body in Arial. One focal point per
slide; the pixel water-drop is the only repeated motif.

---

## Slide 1 — Cover

**On screen:** JALGUARD / NRW COMMAND · "A water-loss command platform that says 'needs
verification' before it says 'leak'." · stats strip: 8 DMAs watched · 5 roles fused · 465 metrics ·
0 auto-dispatch · github.com/shafin027/JALGUARD

**SAY (20 s):**
> "This is JalGuard. It is a command platform for the people who decide where a water crew goes
> tonight. Its one rule is simple: it never says *leak* before it says *needs verification*."

**TRANSITION:** "And that rule exists because water loss tells two lies."

---

## Slide 2 — The problem: two lies

**On screen:** `−129 kL/day` (grey) vs `+18.1 %` (signal red). "apparent loss — a billing batch
landing; nobody should dig for this" vs "night flow above the 28-day baseline — a joint losing
water while the city sleeps." Footer: MAD z 9.43 · CUSUM 15.07.

**SAY (45 s):**
> "Same city, same week. Minus 129 kilolitres per day of 'apparent loss' — that is a billing file
> landing, not a pipe failing. Nobody should dig a road for it. Eighteen point one percent above
> the night-flow baseline — that is real water leaving a real joint. A queue that cannot tell these
> two apart spends a crew-night and a road on paper. So the first thing we built is not a detector.
> It is a discipline."

**BEAT:** point at the two numbers, pause.

**TRANSITION:** "Here is the signal path that enforces it."

---

## Slide 3 — The platform

**On screen:** pipeline — SOURCES → INGEST → 5 ROLES → FUSION → QUEUE → CASE, plus an
OBSERVABILITY rail: `/api/health`, `/api/metrics` (Prometheus), pino JSON events, Grafana dashboard
(provisioned).

**SAY (45 s):**
> "Ingest validates every row and quarantines six of six corrupt ones with a reason. Five roles
> score what survives. Fusion is allowed to change its mind: agreement raises confidence, conflict
> sends the item to a human. The queue ranks survivors with visible factors. A case opens only when
> someone — a human, always — accepts it. And every stage is inspectable: the queue row carries its
> role trace, the case carries its audit, the ingest log carries every rejected row."

---

## Slide 4 — Five roles, live numbers

**On screen:** R1 Temporal (NF +18.1%, MAD z 9.43, CUSUM 15.07) · R2 Hydraulic (PE-4401 open,
WO-8831 13d) · R3 Citizen NLP (3 reports → 2 unique, BN/EN/Banglish) · R4 Ranker (CREW-N1 2/2,
clinic 147 m) · R5 ML Scorer (P(leak)=1.00, ±0.08, cap 0.79). Bar chart: role strength on the live
queue row.

**SAY (50 s):**
> "R1 measures the shape of an onset: robust z nine point four, CUSUM fifteen. R2 knows the field:
> an open pressure event, a work order thirteen days old against a thirty-six-hour SLA. R3 collapsed
> three reports into two unique clusters and distrusts the language tag. R4 respects tonight's crew
> cap — two acoustic jobs, no more. R5 is the trained model, deliberately fenced: it can move
> confidence by eight hundredths and never past zero point seven nine. Fusion does not average
> opinions. It reconciles them."

---

## Slide 5 — Scenario B: the report flood

**On screen:** giant `10 → 6`; "reports in 18 minutes. Duplicate clusters after dedup." "SCADA
stayed flat the whole time." Chips: `review_required` · `conf 0.41` · `verification-first`. Quote:
"A crowd is a signal, not a verdict."

**SAY (50 s):**
> "Ten reports in eighteen minutes. The street is loud. And SCADA says nothing at all. We
> deduplicate: ten raw, six unique — Bangla and English merged by a bilingual lexicon. Three
> reports had no DMA hint; the landmark gazetteer resolved them. Then we refuse to escalate. Zero
> point four one, review_required, verification-first. A crowd is a signal, not a verdict."

**TRANSITION:** "Now the harder one: what happens when the instruments stop talking."

---

## Slide 6 — Scenario C: stale pressure

**On screen:** three columns — STALE / DMA-GUL-014 / 0.56 / rank frozen 14:32Z · OFFLINE /
DMA-MDP-007 / 0.42 / role gap surfaced · LIVE / DMA-DHN-003 / 0.90. Quote: "We would rather show
the gap than invent a number."

**SAY (55 s):**
> "Three DMAs, three honest confidences, one screen. GUL-014 is stale: we freeze its rank at
> fourteen thirty-two, the last good sample, and reduce confidence. MDP-007 is offline: the
> hydraulic role is marked absent and the gap is surfaced instead of smoothed over. DHN-003 is live:
> zero point nine. No degraded DMA ever shows HIGH certainty — that is not a style choice, it is a
> conformance check that fails loudly if it ever happens. We would rather show the gap than invent
> a number."

---

## Slide 7 — Scenarios A, D, E

**On screen:** A BILLING SPIKE `0.15` (metered +37%, inflow flat → artifact, do not dig) · D
COMBINED STRESS `2` (leak + heat surge, both causes) · E CASE CLOSURE `1` (owner preserved, closure
audited, rank refreshed).

**SAY (40 s):**
> "A billing batch that looks like a massive leak — classified as artifact, zero point one five, do
> not dig. A DMA with heat demand and a real leak at once — both causes, one narrative. A closed
> work order — owner preserved, closure audited, rank refreshed. The engine answers with a pattern,
> a confidence and a next step. Never with a verdict."

---

## Slide 8 — The model

**On screen:** weights table (nfUplift +2.13, madZ +1.45, cusum +0.98, lossWidening +2.11,
meteredUplift −0.30, bias −1.54). Stats: **0.9924** 5-fold CV (± 0.0071) · **0.9927**
leave-one-DMA-out · **0.0038** train–test gap · **7/7** organiser-labelled events. Callout:
INFLUENCE ±0.08 · physical-leak patterns only · hard cap 0.79.

**SAY (55 s):**
> "The model is five features and six weights. Cross-validated at zero point nine nine two four,
> plus or minus seven thousandths. Leave-one-DMA-out — train on seven districts, test on the eighth
> — zero point nine nine two seven. Train–test gap: zero point zero zero three eight, which is our
> answer to overfitting. Underfitting is the opposite check: training accuracy zero point nine nine
> six. Seven of seven organiser-labelled events are correct, including three hard negatives: a heat
> surge, a billing batch, and a normal DMA. But the important number is the leash: eight hundredths
> of confidence, physical-leak patterns only, capped below HIGH."

**BEAT:** If asked "is 99% real?" — "On synthetic data it measures the pipeline, not the field.
Field calibration is the roadmap, and we wrote it down."

---

## Slide 9 — Evidence (dark)

**On screen:** 41/41 tests · 18 conformance checks · 22 ms p95 (7,765 requests, 0% errors) · 6/6
quarantined · 448 labelled history rows · 0 auto-dispatches.

**SAY (35 s):**
> "Proof, not promises. Forty-one of forty-one tests. Eighteen live conformance checks in the UI.
> k6 at seven thousand seven hundred requests: p95 twenty-two milliseconds after we fixed a real
> cache-stampede bug we found by load-testing our own API. Zero errors. A clean clone of the
> repository runs this demo with no configuration at all."

---

## Slide 10 — Safety

**On screen:** NEVER vs INSTEAD (no illegal-use verdict, no billing/valves, no auto-dispatch, no
HIGH on stale → review category, advisory queue, acoustic verification, audited human transitions,
freeze + lower confidence).

**SAY (40 s):**
> "Safety is a feature list with teeth. No auto-dispatch. No billing changes, no valve control, no
> accusations — enforced by a wording scan across every UI file and every scenario output, not by
> etiquette. Every case transition is a human action with an audit line. When a feed dies, the
> platform gets quieter, not louder."

---

## Slide 11 — What it takes for real

**On screen:** 01 WATER BALANCE · 02 MNF DISCIPLINE · 03 BILLING RECONCILIATION · 04 LABELLED PILOT.

**SAY (35 s):**
> "What it takes to run this for real: a true IWA water balance, minimum-night-flow discipline,
> pressure–leakage physics, billing reconciliation at the source, and a labelled pilot. We wrote the
> gap down instead of hiding it — `docs/REAL_WORLD.md` is the roadmap."

---

## Slide 12 — Close (dark)

**On screen:** "SUSPECTED LOSS. NEEDS VERIFICATION. HUMAN DECIDES." · WHAT IT IS / WHAT IT PROVES
/ WHAT'S NEXT · github.com/shafin027/JALGUARD

**SAY (20 s):**
> "Suspected loss. Needs verification. Human decides. Click Replay C — the honest one."

---

# 7:00 run-of-show

| Time | Beat |
|---|---|
| 0:00–0:20 | Slide 1 — one rule |
| 0:20–1:05 | Slide 2 — two lies |
| 1:05–1:50 | Slide 3 — pipeline |
| 1:50–2:40 | Slide 4 — five roles |
| 2:40–3:30 | Slide 5 — Scenario B |
| 3:30–4:25 | Slide 6 — Scenario C |
| 4:25–5:05 | Slide 7 — A/D/E |
| 5:05–6:00 | Slide 8 — model + leash |
| 6:00–6:35 | Slide 9 — evidence wall |
| 6:35–6:50 | Slide 10 — safety |
| 6:50–7:00 | Slides 11–12 — real world, close |

**If you get 3 minutes:** slides 1 → 2 → 6 → 8 → 12.

---

# Demo click script (2 min after the deck)

1. **Queue** — GUL-014: evidence chips, factors, R1–R5 trace, **conf 0.79 MED**. "MED is the
   ceiling for an unverified suspicion."
2. **Replay B** (≈5 s on Supabase; the button disables while working) — DHN-003 *Report flood —
   verification-first*, `review_required`, 0.41.
3. **Replay C** — `GLOBAL INGEST: DEGRADED`; GUL-014 frozen **14:32Z** (0.56); MDP-007 offline +
   role gap; DHN-003 live (0.90).
4. **Accuracy** — holdout 2/2, 7/7 active conformance checks, model card.
5. **Maps** — toggle **LIVE OSM** (real Dhaka tiles); fall back to TOPOLOGY if venue Wi-Fi blocks.
6. **Kill Intel Model** — fallback + `review_required`; restore.
7. **Reset Baseline** — clean slate (clears kill switch too).

---

# Q&A — prepared answers

**"Is 99% accuracy real?"** → "On synthetic data it measures the pipeline: CV 0.9924 ± 0.0071, LODO
0.9927, gap 0.0038. Field accuracy needs a labelled pilot — roadmap step 5, `REAL_WORLD.md §8`."

**"Why HIGH on healthy DMAs?"** → "HIGH means high confidence the DMA is **normal**. Leak
suspicions are capped at 0.79 MED until field verification."

**"Does the model drive decisions?"** → "It nudges suspicion confidence ±0.08 on physical-leak
patterns only. Rules and humans own artifacts, bursts, degraded feeds and dispatch."

**"What if Supabase or the model dies?"** → "Degraded-memory mode + deterministic fallback ranker,
both demoed live and covered by tests."

**"Why no Docker deploy?"** → "Compose is authored with db, migrate, seed, app and an observability
profile; this machine has no Docker and little free disk, so it is unexecuted. Vercel + Supabase is
the primary path."

**"What next?"** → "Telemetry adapter + billing reconciliation, FAVAD pressure sensitivity, full
GIS, labelled-incident evaluation."

---

# Numbers cheat sheet (all verified)

| Claim | Value | Source |
|---|---|---|
| Night-flow uplift, GUL-014 | +18.1% (21.5 vs 18.2 kL/h) | `/api/queue`, R1 |
| Robust z / CUSUM | 9.43 / 15.07 | R1 summary |
| Billing artifact | −129 kL/day, conf 0.15 | Scenario A |
| Report dedup | 10 raw → 6 unique | Scenario B |
| Burst conflict | 0.41, review_required | Scenario B |
| Stale freeze | 14:32Z, 0.56 MED | Scenario C |
| Offline role gap | 0.42, review_required | Scenario C |
| Healthy live DMA | 0.90 HIGH | Scenario C |
| Model CV | 0.9924 ± 0.0071 · AUC 0.9997 · Brier 0.0043 | `docs/ML_EVALUATION.md` |
| LODO / train–test gap | 0.9927 ± 0.0145 / 0.0038 | `docs/ML_EVALUATION.md` |
| Labelled events | 7/7 | `docs/offline_validation_results.json` |
| k6 | 7,765 req · p95 22 ms · 0% errors | `docs/LOAD_TEST.md` |
| Tests | 41/41 | `npm run verify` |
| Conformance checks | 18 live | Accuracy panel |
| Ingest quarantine | 6/6 | Quarantine panel |

---

# Delivery notes

- Monochrome deck on purpose: operations briefing, not a startup pitch. Let the one red number
  carry the emotion.
- Slow down on slides 2, 6 and 8 — the three places a judge decides whether you understand
  operations, honesty and ML.
- Never say "100% accurate". Say "7 of 7 labelled events, synthetic CV, field calibration next".
- If the projector washes out grey text, move to the dark slides (9, 12) sooner.
