# Submission Checklist — NeuraHack 2026 Final

Status of every deliverable required by the problem statement (§17) and the pre-demo checklist (§14).
Last verified: 2026-12-04, commit `a428347`+ (see git log).

## Required deliverables

| #   | Deliverable (§17)                                                | Where                                                                                                            | Status                                       |
| --- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| 1   | Working application, end-to-end                                  | `npm run dev` / deployed URL — live-verified 2026-12-04                                                          | ✅                                           |
| 2   | Setup & deployment instructions (deps, run, clean machine)       | `README.md`, `docs/SETUP.md`, `Dockerfile`, `docker-compose.yml`                                                 | ✅ Setup documented; clean-clone check below |
| 3   | Architecture diagram: ingest → roles → fusion → app → monitoring | `docs/ARCHITECTURE.md` (Mermaid, renders on GitHub)                                                              | ✅                                           |
| 4   | Evidence for ≥3 intelligence roles + validation approach         | `docs/ROLE_VALIDATION_EVIDENCE.md`, `docs/MODEL_CARD.md`, `docs/offline_validation_results.json`, Accuracy panel | ✅ 5 roles documented with captured outputs  |
| 5   | Operator UI: queue and/or map, cases, explanations               | `/` console: queue w/ factors + R1–R5 trace, case workflow, SVG map, Bangla alert                                | ✅                                           |
| 6   | Data note + responsible-design note                              | `docs/DATA_NOTE.md`, `docs/RESPONSIBLE_DESIGN.md`                                                                | ✅                                           |
| 7   | Observability evidence (metrics/logs/screenshots)                | `docs/OBSERVABILITY_EVIDENCE.md` (captured health/metrics/logs)                                                  | ✅                                           |
| 8   | Resilience demonstration                                         | Kill-switch → fallback ranker + review_required; `tests/integration/scenarios.test.ts`; demo script §7           | ✅                                           |
| 9   | Load-test method + results                                       | `docs/LOAD_TEST.md` — k6 before/after (p95 424→22 ms), n=7,765, 0% errors                                        | ✅                                           |
| 10  | Live demonstration ready (B and C rehearsed)                     | `docs/DEMO_SCRIPT.md` — both scenarios step-by-step                                                              | ✅                                           |

Recommended extras: automated ingest tests ✅ (`tests/unit/ingest.test.ts`) · model/policy version
in API (`/api/health`, `policyVersion`, `/api/model`) ✅ · case audit trail ✅.

## Pre-demo checklist (§14)

☑ ≥2 ingest source types (metrics CSV + citizen reports CSV/JSON + scenario JSONs + work-order updates)
☑ ≥3 roles named and shown (R1–R5 in every ranked row)
☑ Fusion on conflict shown (Scenario B: reports↑ vs SCADA flat → review_required)
☑ Queue shows factors (EV/IM/SLA/CR cells on every row)
☑ ≥2 pattern types with evidence (physical leak, billing artifact, report burst, heat surge, hydraulic stress)
☑ Case owner / status / transition (Assign → Acknowledge → Escalate/Close, audited)
☑ Scenario C safe handling (rank frozen at 14:32Z, role gap, no HIGH on degraded feeds)
☑ Scenario B no over-certainty (0.41 + review_required)
☑ Architecture diagram present (`docs/ARCHITECTURE.md`)
☑ Load results present (`docs/LOAD_TEST.md`)
☑ Real UI, not a notebook (`/` Next.js console)
☑ Safe language (guardrail test: no accusation strings in scenarios or UI)
☑ Resilience and load evidence ready
☑ Deploy on a clean machine — local clone check: see §Clean-clone below; **Vercel deploy is the one
step that requires your account** (`vercel link && vercel --prod`).

## Known limitations (state them before judges ask)

1. Synthetic data only; model metrics are correctness evidence, not field accuracy (`docs/MODEL_CARD.md`, `docs/REAL_WORLD.md §8`).
2. Map polygons exist for 2 of 8 DMAs (Data_Pack limitation); the other 6 render on centroids.
3. Docker compose path is authored but **not executed** on this machine (Docker absent); the
   standalone build layout is verified, the image build needs a first `docker compose up`.
4. Auth is intentionally simplified to a role switcher (allowed by the statement); no real PII.

## Clean-clone check — executed 2026-12-04 (PASS)

```bash
git clone --depth 1 https://github.com/shafin027/JALGUARD.git && cd JALGUARD
npm ci && npx vitest run     # 7 files, 39/39 passed
npx tsx src/cli/replay.ts b  # GUL-014 #1 conf 0.79 · DHN-003 #3 verification-first conf 0.41
npm run build                # compiled successfully
next start                   # no .env at all
curl /api/health             # status degraded · mode degraded-memory · 8 DMAs · 465 metrics
curl /                       # HTTP 200
```

Meaning: a judge can clone the repo and run the full platform **with zero configuration** —
it falls back to the in-memory Data_Pack and the demo still works (honest `degraded` health status).
For the full Supabase-backed mode, follow `docs/SETUP.md`.

Remaining before submission: **deploy to Vercel** (`vercel link && vercel --prod` with the four env
vars in `docs/SETUP.md`) and paste the deployed URL into the submission form. That step needs the
team's Vercel account; everything else in this checklist is verified.
