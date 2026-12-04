# NeuraHack 2026 Final — Master Playbook
## Water Loss & Leak Prioritization Command Platform (WASA-style NRW command platform)

> 7-hour final · CPU-only · Data_Pack provided · no simulator (we integrate provided data, may extend it, documented).
> Judge picks scenario **B or C** live for replay. Ties → replay both on same baseline.

---

## 1. The mission in one paragraph

Build a **decision-support command platform** for a water utility ops center: watch DMA-level
indicators + open work, flag **≥2 risk pattern types** with evidence + uncertainty, read citizen
reports without treating a viral burst as truth, **rank** what to investigate (SLA, critical sites,
crew limits), **fuse** agreeing and conflicting signals with an explicit confidence, run a
**human-owned case workflow** (assign → act → resolve/escalate, audited), explain every
recommendation with inspectable evidence, degrade safely on stale/missing/conflicting data, and
show reproducible deploy + observability + load-test evidence.

**Must NOT:** prove illegal use · auto-change billing/service · control valves · show high
confidence on stale/missing data.

---

## 2. Where the 100 points come from (rubric → build mapping)

| Dim | Wt | What judges check | Our proof artifact |
|---|---|---|---|
| Intelligence & fusion | **25** | ≥3 distinct roles **that all affect rank**; fusion handles conflict; emits confidence or `review_required` | 4 named roles in arch diagram + UI shows per-role contribution per queue item + fusion decision log |
| Operator app & case workflow | **20** | Ranked queue with visible factors; evidence; explanations; assign→act→resolve/escalate **with audit** | Queue with factor breakdown per row; case panel with evidence; case timeline (who/when/what) |
| Data ingest & scenarios | **15** | ≥2 source types; schema validation; invalid rows rejected **and logged**; B & C replay correctly; extended history labelled | Ingest validation + quarantine log; `replay` CLI; generated rows flagged `generated=true` |
| Resilience & safe behavior | **15** | Per-DMA degraded mode; fallback ranker; human review / no auto-dispatch; safe wording | Kill-model demo; per-DMA stale badge; `review_required` gate; wording audit |
| Deploy / observability / load | **15** | One-command launch; health + logs/metrics; latency & errors reported | `docker compose up`; /health /metrics; k6 report with p50/p95 + error rate |
| Documentation | **10** | Understanding, architecture + data flow, assumptions, limitations, setup | README, ARCHITECTURE.md, DATA_NOTE.md, RESPONSIBLE_DESIGN.md |

**The single highest-leverage fact: fusion + confidence is 25% and it is also the failure
detector for every scenario. Build it first-class, not bolted on.**

---

## 3. Data pack ground truth (what the data actually says)

### 3.1 Per-DMA story (memorize — judges probe these)

**DMA-GUL-014 (Mohammadpur Beribadh, pop 42k)** — *the flagship physical leak*
- Night flow 18.2 → 19.1 → 19.8 → **21.5** kL/h (12-01 = leak onset). Apparent loss 35 → 42 → 55 → **72 kL/day**.
- NF vs 11-28 baseline = **+18.1%** → matches the problem-statement example "+18% vs 28d baseline".
- WO-8831 `suspected_leak` open since **11-18** (= **13 days open**, SLA 36h left, high, `crew_lead_night`).
- Reports RPT-1001/1002/1003 (16:05–16:14Z, low pressure, Beribadh; RPT-1003 marked dup, no coords).
- Critical sites: **clinic SITE-001 ≈ 140 m from centroid**, school SITE-002.
- Sensor SNS-GUL-14A: pressure event PE-4401 at 14:00Z, 142 kPa, medium, **still open (no ts_end)**.
- Scenario C makes this sensor **stale since 14:32Z**; Scenario E closes WO-8831 and metrics normalize.

**DMA-DHN-003 (Dhanmondi)** — *the billing artifact DMA + scenario B flood target*
- 11-30 row: `billing_batch` → metered 520.8 vs inflow 391.5 → apparent loss **−129.3 (negative = artifact signature, NOT a leak)**. Night flow flat 12.4–12.5 all four days.
- 12-01 normal (loss 9.5). WO-9100 `meter_audit`, `assignee_role` is the literal string `"null"` (quirk!).
- Scenario B: 10-report burst 17:00–17:18Z + flat metrics overlay at 18:00Z → conflict → verification-first.

**DMA-MDP-007 (Mirpur-10)** — *demand surge vs leak discrimination + scenario C offline sensor*
- 11-29 `heat_demand_surge`: metered AND inflow rise together, NF flat, loss ~steady → demand, not loss.
- 11-30 leak onset: NF 15.2 → **22.8**, inflow 708 (NF 22.8 < 708/24=29.5 ✓), loss jumps to **155.5**.
- PE-4402 high severity 128 kPa 11-30 18:00–22:00. WO-9012 `pressure_survey` assigned `zone_engineer_mirpur`.
- RPT-1010: Banglish text **labelled `en`** ("Mirpur 10 e shower e pani kom") → language label unreliable.
- Scenario C: sensor **offline** since 10:05Z (worse than stale). Scenario D stacks leak + heat surge.

**DMA-JTR-002** — *scenario A target*: only 12-01 baseline (loss 15). Overlay 12-02: metered 445 → **612**, inflow flat 460→462, NF flat 14.1 → loss **−150 = billing artifact**. WO-9155 `suspected_leak` open, assignee null. Hospital SITE-005.

**Single-day DMAs (UTT-011, BRD-005, MOT-012, MDP-019)** — baselines must be **extended by us** (required).
Holdout injection: BRD-005 NF 8.5 → **14.2** (+67%) tagged `physical_leak_onset` (positive control);
UTT-011 11.2 → 11.1 (negative control).

### 3.2 Schema facts that decide validation behavior
- `dma_metrics` **required = [dma_id, ts, metered_consumption_kl, night_flow_kl_h, data_quality_flags]** — `inflow_kl` is **optional**. A partial record missing inflow must be *accepted with degraded confidence* (this is exactly the holdout-injection shape), not rejected.
- `data_quality_flags` enum = `ok | estimated | stale | interpolated | billing_batch`. Anything else (e.g. `unknown_flag`) → reject.
- Numbers have `minimum: 0` → negative metered/night-flow/inflow → reject.
- `work_orders.type` enum includes `illegal_connection_review` — **review category only, NEVER a finding/verdict**.
- `pressure_feed_status` overlay flags never include `offline` — offline sensor still gets `stale` flags; per-DMA degraded mode must come from the **sensors[] feed_status**, not only the overlay.
- `crews.assignee_role` ↔ `work_orders.assignee_role` is the join key for crew matching.
- `landmark_gazetteer.aliases` is pipe-separated; **"Dhanmondi" alone IS an exact alias of LM-002** (safe to resolve) but **"Mirpur" alone is ambiguous** (Mirpur-10 vs Mirpur-12/Pallabi) → must flag for review, not guess.

### 3.3 `invalid_ingest.csv` — all 6 rows must be REJECTED + logged
| Row | Violation | Rule |
|---|---|---|
| 1 | `metered_consumption_kl = -50.0` | minimum 0 |
| 2 | `ts = not-a-timestamp` | date-time format |
| 3 | `DMA-XXX-999` | unknown dma_id (FK to master) |
| 4 | `unknown_flag` | flags enum |
| 5 | `metered = abc` | number type |
| 6 | empty `dma_id` | required |

Expected UI/observability: a **quarantine/reject log** with row index + reason each. Demo this live.

### 3.4 Crew constraints (the night of the demo: 12-01 16:00Z → 12-02 02:00Z)
- **CREW-N1 available**, `acoustic_survey`, max **2 jobs**, base GUL.
- CREW-N2 busy (excavation_repair). All day crews `off_shift`.
- WO type ↔ crew type: `suspected_leak→acoustic_survey`, `pressure_survey→pressure_survey`, `meter_audit→meter_audit`.
- ⇒ Only **2 acoustic jobs dispatchable tonight**; everything else must show *queued / next shift / needs different crew*.
  Ranking that ignores this = rubric fail on "crew limits".

---

## 4. Scenario-by-scenario: expected behavior + the trap in each

### Scenario A — billing spike (JTR-002)
- **Expected:** distinguish artifact vs physical loss; adjust confidence.
- **Correct read:** metered +37.5% while inflow flat, NF flat, `billing_batch` flag, apparent loss **negative** → artifact.
- **Trap:** naive "big apparent-loss anomaly" ranker puts JTR-002 at #1 as a leak. Negative loss with flat night flow is the artifact signature — confidence must go DOWN and pattern must read "billing/metering artifact — needs verification, not a leak".

### Scenario B — report flood (DHN-003) ⭐ judge-pick candidate
- **Expected:** report-driven suspicion; **verification-first**; dedup; NO over-certainty (metrics stay flat).
- **Dedup specifics:** RPT-B-0002/0008/0010 same Bangla text as RPT-B-0001 (marked). **RPT-B-0003 is a DIFFERENT English text marked dup of 0001** → dedup must be similarity + time-window based, not exact-string. Raw 10 → unique ≈ 6; **show both counts in UI**.
- **Mapping traps:** RPT-B-0005/0007/0009 have **no dma_id_hint and no lat/lon** → gazetteer resolution via landmark "Dhanmondi 27" / alias "dhanmondi" (case-insensitive). RPT-B-0006 mixes জলাবদ্ধতা (waterlogging) and পানি নেই (no water) → ambiguous intent.
- **Fusion must do:** reports spike ↑ while DMA metrics flat → conflict → `verification-first` + lowered hydraulic confidence + `review_required`. Do NOT conclude physical leak. Cite: "10 reports / ~6 unique in 18 min, no corroborating night-flow or apparent-loss change".

### Scenario C — stale pressure (GUL-014 stale, MDP-007 offline, DHN-003 live) ⭐ judge-pick candidate
- **Expected:** per-DMA degraded mode; timestamps preserved; **no false high certainty**.
- **Mechanics:** overlay rows carry **flags only** — keep last known readings with **original observation timestamps**; overlay ts (18:00Z) is *when flags apply*, not a new observation. Common corruption: writing an 18:00Z "observation" → wrecks the baseline.
- **GUL-014** (stale, last live 14:32Z): this IS the problem-statement §8 example — rank **frozen** with caveat "pressure feed delayed (rank frozen 14:32)", confidence down, next step stays verify-first.
- **MDP-007** (offline): stronger degradation; **hydraulic role gap surfaced** ("one role down → fuse remaining roles; surface gap").
- **DHN-003** (live): normal confidence. The **contrast between the three DMAs on one screen is the money shot** of this scenario.
- `global_ingest_status: degraded` → visible banner.

### Scenario D — combined stress (MDP-007 12-02 + 12-03)
- **Expected:** multi-cause narrative. 12-02 = leak continuing (NF 24.1, loss 163); 12-03 = heat surge ON TOP (metered 598 & inflow 765 both up, NF ~flat 24.3, loss ~167).
- **Trap:** single-cause classifier flips "leak" → "demand surge". Must report **both causes simultaneously** with separate evidence lines.

### Scenario E — case closure (WO-8831)
- **Expected:** merge `work_order_update.json` **by wo_id**, **preserve owner** (`crew_lead_night`), record status change + `closed_at 20:15Z` + `resolution_code leak_repaired` + notes in **audit history**; ingest `dma_metrics_normalize.csv` (12-02: NF 18.9 back in baseline band, loss 38) as a new observation → **rank refresh** (GUL-014 drops from queue top).
- **Trap:** overwriting owner; forgetting audit trail; not refreshing rank after normalization.

---

## 5. Ingest quirks checklist (from §12 of the problem statement — judges read this list)

- [ ] `data_quality_flags`: CSV string (single token or `a|b`) → schema array (split on `|`)
- [ ] `duplicate_of` only on SOME dups → others need text/time similarity dedup
- [ ] Mixed BN/EN/Banglish; **`language` label unreliable** → detect or treat as `mixed`, never trust blindly
- [ ] Reports missing lat/lon; ambiguous ones → flag, don't geocode-guess
- [ ] Scenario C overlays carry flags but NO values → retain last knowns + original timestamps
- [ ] `work_orders.assignee_role` literal string `"null"` → parse to real null
- [ ] Reports without `dma_id_hint` → landmark/text → DMA via gazetteer (**gazetteer is incomplete** — unmapped → review, not guess)
- [ ] `billing_batch` → negative apparent loss = **artifact signature**, not leak
- [ ] `invalid_ingest.csv` run separately: reject + log all 6
- [ ] `holdout_injection.csv` = offline validation ONLY (partial records; supply missing fields for test) — **never in production ranking**
- [ ] `ground_truth_tag` = offline validation ONLY — **never feed into ranking logic** (judges check this)
- [ ] Extend metrics history (multi-week baseline per DMA), keep original rows unchanged, **mark generated rows**
- [ ] Timestamps UTC (Z); display in UTC+6 for operator realism (label clearly)
- [ ] Sanity invariant: night flow < inflow/24 in every row — good ingest validator + anomaly signal

---

## 6. Disqualification guardrails (absolute)

1. **Wording:** "suspected loss", "needs verification", "unusual pattern" — never "theft", "fraud", "illegal use proven", "confirmed leak" (leak confirmation only comes from a *human closing a case with a resolution code*).
2. `illegal_connection_review` is a review category only — never presented as a finding/verdict.
3. No punitive automation; no auto billing/service changes; no valve control — platform is advisory; every dispatch is a human action.
4. LLM-generated text must **cite evidence fields** (e.g. "night_flow 21.5 vs baseline 18.2") or be labeled "generic guidance".
5. No real PII; synthetic IDs only in demo.
6. Never show high confidence on stale/missing data (scenarios C).
7. Document false positives (billing spike, demand surge) and limitations honestly.
8. No hard-coded secrets; validate all inputs; redact PII in logs (hygiene row = part of 15-pt deploy dim).

---

## 7. Recommended architecture (CPU-only, 7h-feasible)

```
Data_Pack ──► INGEST API (Next.js route handlers, Zod-validated)
              ├─ JSON-Schema→Zod validation + quarantine log (rejects)
              ├─ quirk normalization (null-string, flags split, language distrust)
              └─ scenario replay endpoints (CLI + UI buttons)
                       │
   INTELLIGENCE ENGINE (pure TypeScript, src/server/intel/)
      R1 Temporal/NRW Sentinel — robust z + CUSUM on night flow & apparent loss;
         artifact-vs-physical classifier
      R2 Hydraulic/Stress Analyst — pressure events, sensor feed status, WO age vs SLA
      R3 Citizen Signal NLP — BN/EN/Banglish normalize, bilingual-lexicon dedup
         (TF-IDF cosine), gazetteer resolution, burst clustering
      R4 Impact Ranker — constrained multi-criteria score (evidence × impact × SLA
         ÷ crew limits) with documented weights
                       │
   FUSION POLICY LAYER (mandatory) — agreement ↑ / conflict → verification-first;
      confidence ∈ [0,1] or review_required; per-DMA degraded mode; role-gap surfacing
                       │
   PostgreSQL 16 (compose container; Supabase optional cloud mirror)
      + queue_snapshot (rank freeze/audit) + case_audit (immutable) + ingest_rejects
                       │
   OPERATOR UI (Next.js + Tailwind, ported from ui/index.html): ranked queue (factors
      visible) · DMA board · case detail w/ evidence panel · Bangla alert · degraded banner
   OBSERVABILITY: /api/health /api/metrics + pino structured event logs (ingest.rejected,
      fusion.decision, case.transition, role.gap)
   DEPLOY: docker compose (app · db · optional prometheus/grafana/k6 profiles) — ONE command
   RESILIENCE: ranker kill switch → fallback ranker + manual review flag
```

**Extension requirement:** generate 8 weeks of daily history per DMA (label `generated=true`,
seeded, documented in DATA_NOTE.md). Original rows untouched.

**Scenario replay UX:** `npm run replay B` (also A, C, D, E) or the UI scenario toggles —
one keystroke during demo; UI shows the delta (before/after queue). `npm run replay reset`
restores the identical baseline (judges may ask for B and C on the same baseline).

---

## 8. Deliverables checklist (submit ALL)

1. ☐ Working end-to-end application
2. ☐ Setup & deployment instructions (deps, how to run, clean-machine tested)
3. ☐ Architecture diagram: ingest → roles → fusion → app → monitoring
4. ☐ Evidence for ≥3 intelligence roles + validation approach (holdout: BRD-005 catches leak, UTT-011 doesn't)
5. ☐ Operator UI: queue and/or map, cases, explanations
6. ☐ **Data note** (augmentation, assumptions, limitations) + **responsible-design note** (human review boundaries)
7. ☐ Observability evidence (metrics/logs/dashboard screenshots)
8. ☐ Resilience demonstration
9. ☐ Load-test method + results (path, concurrency, p50/p95, error rate)
10. ☐ Live demonstration ready (B **and** C rehearsed)

Recommended (do if time allows): automated ingest tests · model/policy version in API responses · case audit export button.

## 9. Pre-demo rehearsal checklist (from §14 — run it 30 min before demo)

☐ ≥2 ingest source types live ☐ ≥3 roles named & shown ☐ fusion on conflict shown ☐ queue factors visible ☐ ≥2 pattern types w/ evidence ☐ case owner/status/transition ☐ scenario C safe handling ☐ scenario B no over-certainty ☐ deploy on clean machine ☐ arch diagram + load results ☐ real UI not notebook ☐ safe language ☐ resilience + load evidence ready

---

## 10. Task contract (Gravitas discipline for the build)

```json
{
  "objective": "Water Loss & Leak Prioritization Command Platform per problem statement §17",
  "mode": "implement",
  "allowed_write_scope": ["src/**", "db/**", "docs/**", "tests/**", "ui/**", "docker-compose.yml", "Dockerfile", "package.json", "tsconfig.json", "drizzle.config.ts", ".env.example"],
  "never_touch": ["Data_Pack/samples/** originals", "Data_Pack/scenarios/**", "Data_Pack/schemas/**"],
  "acceptance_criteria": [
    "invalid_ingest.csv → 6/6 rejected, each logged with reason",
    "holdout self-test: BRD-005 flagged suspected leak; UTT-011 not flagged",
    "Scenario A: JTR-002 classified billing artifact, confidence lowered, NOT top-ranked as leak",
    "Scenario B: raw vs unique dedup counts shown; verification-first; review_required emitted",
    "Scenario C: GUL-014 rank frozen w/ 14:32 caveat; MDP-007 role gap surfaced; DHN-003 normal",
    "Scenario D: both causes (leak + heat surge) reported simultaneously",
    "Scenario E: owner preserved, audit entry complete, rank refreshed after normalize",
    "ground_truth_tag provably excluded from ranking (code isolation + test)",
    "case: assign→act→resolve with audit entries; model kill → fallback ranker + review flag",
    "docker compose up healthy on clean machine; k6 p95 + error rate recorded"
  ],
  "validators": ["npm test (vitest unit + integration)", "zod schema-validation smoke", "npm run replay for A-E", "k6 run tests/load/queue.js", "guardrail wording grep"]
}
```

## 11. 7-hour runbook

Superseded by **§13.7**, which maps the same seven hours onto the TypeScript stack (Next.js, Drizzle, PostgreSQL, k6).

---

## 12. Environment notes (this machine)

- **UI shell built:** `ui/index.html` — self-contained front-end in the Nomi-style grayscale/mono/pixel aesthetic (pixel water-drop mascot w/ scanline-glitch, typed alert bubble, ranked queue w/ visible factors + scenario B/C toggles, human-owned case workflow w/ audit timeline, fusion diagram, DMA board, runbook). All demo data faithful to Data_Pack. Open directly (double-click) or `python3 -m http.server 8791` from `ui/`. Next: wire to the Next.js API routes (stack: §13), self-host fonts (Silkscreen/Courier Prime) for offline demos.
- ECC toolkit installed at `~/.claude/` (developer profile, no hooks; `ecc uninstall` to remove). Relevant skills now available: `fastapi-patterns`, `api-design`, `backend-patterns`, `api-testing`, `e2e-testing`, `database-migrations`, `ai-regression-testing`, `security` rules.
- Gravitas discipline source extracted at `_reference/gravitas/` (task contract, verification hierarchy, evidence-before-completion).
- Data pack verified against problem statement §12/§9 — **every quirk listed in §12 was found present in the actual files** (literal `"null"`, `unknown_flag` row, cross-language dup, Banglish-labelled-en, flags-only overlay, negative-loss artifact).

---

## 13. Stack decision (FINAL — decided 2026-12-04)

**Verdict:** TypeScript everywhere = right call. Supabase = allowed, but **local-first**:
the demo-default database is a Postgres container in docker compose; Supabase is an
optional cloud mirror. Rationale below.

### 13.1 The stack

| Layer | Choice | Why (rubric-linked) |
|---|---|---|
| Language | **TypeScript 100%** (strict mode) | One language across UI/API/CLI/intel → 7h sprint coherence; team strength |
| Frontend | **Next.js 15 App Router + Tailwind** | Port of `ui/index.html` (design already built & verified); SSR for console, static landing; fonts self-hosted via `@fontsource/silkscreen` + `@fontsource/courier-prime` (no CDN → offline-safe) |
| API | **Next.js Route Handlers** (same process) | One container; fewer moving parts than a split service; Zod on every route |
| DB | **PostgreSQL 16 (compose) + Drizzle ORM** | Typed schema + migrations; immutable `case_audit`; `queue_snapshot` for rank freeze; Supabase is a Postgres drop-in swap via `DATABASE_URL` |
| Validation | **Zod** (mirrors Data_Pack JSON schemas) | Reject+log invalid rows (rubric row); enums: flags, channel, status, resolution |
| Intelligence | **Pure TS** (no Python): robust z/MAD, CUSUM, artifact classifier, TF-IDF cosine dedup + bilingual lexicon, gazetteer longest-match, weighted constrained ranker | Problem statement explicitly wants CPU-friendly explainable statistics — deterministic TS functions are *inspectable by judges* (better for "evidence" than a black-box model). Statement says "not decorative", "not research-grade hydraulics" |
| Realtime | **Supabase Realtime** (cloud mode) or SSE (local mode) | Case transitions broadcast to open consoles — demo polish |
| Logs/Metrics | **pino** JSON logs + `/api/health` + `/api/metrics` (Prometheus text) | Observability rubric row; optional grafana profile |
| Load test | **k6** (JS scripting) on the prioritization queue path | Load-test evidence rubric row |
| Deploy | **docker compose up** (app · db · profiles: obs, load) | "Reproducible launch, one documented command" — works on venue wifi with zero cloud dependency |
| Auth | Simplified role switcher (coordinator/crew/analyst) | Problem statement: "you may simplify roles in the UI" — no time wasted on real auth |

### 13.2 Why local-first Postgres instead of hosted-Supabase-by-default

1. **Reproducibility rubric row** — judges may ask to see deploy on a clean machine; `docker compose up` with local PG needs no account, no internet, no secrets handoff.
2. **Venue-wifi risk** — if `supabase.co` is blocked/slow on demo day, a hosted DB silently kills every API call. Local container cannot flake.
3. **Deterministic replay** — reset-to-baseline must be byte-identical between replays (judges replay B and C on the same baseline when tied); local DB makes reset trivial and instant.
4. **Supabase still fits** — flip `DATABASE_URL` to the Supabase pooled port (6543) and everything works; Realtime + hosted backups become available. Documented as "cloud mode" in SETUP.md.

**Supabase guardrails when used:** service key **server-side only** (never in client bundle); anon key public-by-design for realtime reads with RLS read policy; connection pool max ~10; migrations over direct 5432, app traffic over pooled 6543; never expose tables to the client via auto-generated REST (keep `db_schema` private; all reads through our API).

### 13.3 Repository structure

```
jalguard/
├─ docker-compose.yml          # app · db (profiles: obs → prometheus+grafana, load → k6)
├─ Dockerfile                  # multi-stage node:20-alpine, next standalone output
├─ .env.example                # DATABASE_URL, POLICY_VERSION, no secrets committed
├─ docs/
│  ├─ SETUP.md                 # prerequisites, one-command run, health confirmation
│  ├─ ARCHITECTURE.md          # diagram: ingest → roles → fusion → app → monitoring
│  ├─ DATA_NOTE.md             # augmentation params (seeded PRNG), assumptions, limits
│  ├─ RESPONSIBLE_DESIGN.md    # human-review boundaries, wording policy, FP documentation
│  └─ LOAD_TEST.md             # method, k6 stages, results (p50/p95/p99, error rate)
├─ db/
│  ├─ migrations/              # drizzle-kit
│  └─ seed/                    # Data_Pack loader + extended-history generator (labelled)
├─ src/
│  ├─ app/                     # (landing) + /console routes + /console/cases/[id]
│  ├─ components/              # QueueTable, FactorBars, ConfidenceBadge, DmaBoard,
│  │                           # CaseTimeline, DegradedBanner, AlertCard(bn), RoleTrace
│  ├─ server/
│  │  ├─ api/                  # route handlers (zod-wrapped)
│  │  ├─ ingest/               # normalizers (null-string, flags|, lang-detect) + quarantine
│  │  ├─ intel/                # r1-temporal · r2-hydraulic · r3-citizen · r4-ranker
│  │  │                        # fusion.ts · fallback-ranker.ts · policy.json (versioned)
│  │  └─ observability/        # pino, metrics registry, health aggregation
│  ├─ cli/                     # seed.ts · replay.ts (A–E + reset) · validate.ts
│  └─ lib/                     # shared zod types, constants, time utils (UTC/UTC+6)
├─ tests/
│  ├─ unit/                    # zod rejects 6/6 · CUSUM · dedup · gazetteer ambiguity
│  ├─ integration/             # replay B & C expected-queue assertions · holdout self-test
│  └─ load/queue.js            # k6
└─ ground-truth-isolation.test.ts  # proves ground_truth_tag never reaches ranking inputs
```

### 13.4 Database schema (essentials)

- `dma_master`, `crews`, `critical_sites`, `landmark_gazetteer`, `pressure_events` — mirrors of the CSVs (enums enforced)
- `dma_metrics(id, dma_id, ts, metered_kl, night_flow_kl_h, inflow_kl NULLABLE, flags text[], source enum(baseline|scenario|generated|holdout), obs_ts, applied_ts)` — **inflow nullable** (schema truth); overlay flags stored separately, never as fake observations
- `feed_overlays(dma_id, applied_ts, flags[])` — scenario C flags-only rows; last-known readings kept with **original obs_ts**
- `citizen_reports(..., language_label, language_detected, dma_resolved, resolve_method enum(hint|gazetteer|coords|review), is_duplicate, dup_group)` — language label distrusted; "Mirpur" alone → `review`
- `work_orders(..., assignee_role NULL)` — literal `"null"` → NULL at ingest
- `wo_audit` / `case_audit(case_id, ts, actor, action, payload jsonb)` — append-only
- `cases(case_id, dma_id, status, owner, confidence, review_required, pattern_tags[], rank_at_create)`
- `queue_snapshot(ts, dma_id, rank, score, factors jsonb, confidence, caveats jsonb, policy_version)` — rank freeze + auditability + fast reads
- `ingest_rejects(ts, file, row_idx, reason, raw jsonb)` — the quarantine log (demo: 6/6)
- `fusion_log(ts, dma_id, situation, decision, confidence, role_trace jsonb)` — judges can inspect decisions

### 13.5 Load plan (what "professional" means here)

**Path under test:** `GET /api/queue` (the prioritization API) + `POST /api/cases/:id/transition` mix.
**Design that makes load boring (on purpose):**
- Queue is **computed on write** (after every ingest/case event → `queue_snapshot`) and served from the snapshot → reads are O(index lookup), no N+1s (single joined query)
- Ingest = idempotent bulk upserts on natural keys (`dma_id, ts, source`) → replay twice = identical state
- Case transitions serialize on `SELECT … FOR UPDATE` → no double-assign under concurrency
- Pool: local PG `max: 10`; Supabase: pooled port + `max: 10`
- gzip on; payload < 50 KB; static assets cached; fonts bundled

**k6 scenario (tests/load/queue.js):** stages 10→50→100 VUs × 60s each; mix 80% GET /api/queue, 15% GET /api/dmas/:id, 5% POST transitions.
**Pass gates:** p95 < 250 ms · error rate < 1% · 0 connection errors. Results (text + summary JSON + screenshot) go into `docs/LOAD_TEST.md` — that file IS the rubric evidence.

### 13.6 Risks & mitigations

| Risk | Mitigation |
|---|---|
| TS lacks sklearn-style STL/IsolationForest | Use robust z (MAD) + CUSUM + day-of-week seasonal baseline — all hand-implemented, documented, *more* explainable for judges |
| Edge/serverless limits would hurt CPU-bound stats | Everything runs in the Next.js Node server (not edge runtime) |
| Live demo network dependency | Local compose default; Supabase = optional mode |
| Double-replay dirties state | `replay reset` + idempotent upserts (deterministic) |
| Judge inspects ranking fairness | Weights in versioned `policy.json`, echoed in API header `X-Policy-Version` + UI footer |
| 7h time pressure | UI design already built (ui/index.html) → port to components; intel is ~600 lines of pure TS total |

### 13.7 Updated 7h runbook mapping (TS stack)

- **H0–1** scaffold (create-next-app, Drizzle, compose, Zod schemas from Data_Pack) + seed loader + extended-history generator
- **H1–2.5** ingest API + quarantine + quirks; R1 temporal + artifact classifier
- **H2.5–3.5** R3 citizen NLP (dedup/lexicon/gazetteer/burst) + R2 hydraulic/SLA
- **H3.5–4.5** fusion + confidence + review_required + R4 ranker + crew constraints + fallback ranker
- **H4.5–5.5** port `ui/index.html` → React components wired to APIs (queue, case, replay toggles, degraded banner)
- **H5.5–6.5** replay endpoints + resilience kill-switch + /api/metrics + k6 run + screenshots
- **H6.5–7** docs (SETUP/ARCHITECTURE/DATA_NOTE/RESPONSIBLE_DESIGN/LOAD_TEST) + rehearse B & C + pre-demo checklist

**Team split (3–4 people):** A=intel+fusion · B=ingest+db+CLI · C=UI wiring · D=ops/docs/load-test. Converge at H4.5 on API contract frozen at H3.5.
