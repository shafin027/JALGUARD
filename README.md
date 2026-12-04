# JALGUARD — Water Loss & Leak Prioritization Command Platform

**NeuraHack 2026 Final · Team NSUCEC**  
**Tech Stack:** Next.js 15 App Router · TypeScript (Strict) · Tailwind CSS v4 · Drizzle ORM · Supabase PostgreSQL · Vercel

JalGuard is an advisory decision-support command platform for municipal water utility operations centers (WASA-style NRW workflows). It fuses multi-stream telemetry, hydraulic work orders, and multilingual citizen signals while surfacing uncertainty, preserving human ownership on every dispatch, and degrading safely when feeds stall or models fail.

---

## Key Capabilities

- **5 Intelligence Roles + Dedicated Fusion Policy (`src/server/intel/`)**:
  - **R1 · Temporal / NRW Sentinel**: Robust MAD z-score + CUSUM on night flow & apparent loss; separates physical loss from negative-loss billing artifacts (`Scenario A`) and tracks simultaneous multi-cause stress (`Scenario D`).
  - **R2 · Hydraulic / Stress Analyst**: Pressure event tracking, sensor feed health (`live` / `stale` / `offline`), partial-record handling (`inflow_kl` optional), and open work-order SLA urgency.
  - **R3 · Citizen Signal NLP**: Distrusts incoming language tags (re-detecting `bn`/`en`/`banglish`/`mixed`), deduplicates across Bangla & English via bilingual-lexicon + cosine similarity (`Scenario B`: 10 raw → 6 unique), resolves missing `dma_id_hint` via longest-match gazetteer, and flags bare `"Mirpur"` for human review.
  - **R4 · Impact & Constraint Ranker**: Ranks DMAs by weighted `EV / IM / SLA / CR` factors constrained by shift crew availability (`CREW-N1` 2-job acoustic night cap vs `off_shift` day crews).
  - **R5 · Trained ML Scorer**: Logistic-regression P(leak onset) from 5 temporal features (`src/lib/risk-model.json`, trained in TypeScript via `npm run train`). Influence is bounded to ±0.08 confidence and capped at 0.79 — an unverified suspicion can never become HIGH; heuristic fallback if the artifact is missing (`docs/MODEL_CARD.md`).
  - **Fusion Policy + Fallback Ranker**: Agreement raises confidence; conflict lowers confidence and emits `review_required`; `Scenario C` preserves original `obs_ts` and freezes stale rank; model kill-switch engages deterministic SLA fallback.
- **Data_Pack Ingest Hardening (`src/server/ingest/`)**:
  - Rejects and logs all `6/6` corrupted rows in `Data_Pack/samples/invalid_ingest.csv`.
  - Extends baseline history by 56 deterministic days (`generated = true`) per DMA while leaving original rows untouched.
  - Strictly excludes `ground_truth_tag` from all inference/ranking types (`Omit<DmaMetricRecord, "groundTruthTag">`).
- **Maps (`src/components/DmaSignalsBoard.tsx`, `src/components/OsmMap.tsx`)**:
  - Offline SVG topology: 2 GeoJSON polygons + 6 centroids + 5 critical sites (Data_Pack limitation).
  - **LIVE OSM** toggle: Leaflet over OpenStreetMap tiles showing the same DMAs in real Dhaka
    geography, with markers inheriting the queue's grayscale status (solid = suspected loss,
    dashed ring = degraded feed). Topology remains the offline fallback.
- **Supabase Backend & Vercel Ready (`src/db/`, `supabase/migrations/`, `src/server/store/`)**:
  - Supports **Supabase PostgreSQL (Drizzle ORM)**, **Supabase HTTPS REST (`@supabase/supabase-js`)**, and **resilient degraded-memory fallback** if DB connectivity fails.

---

## Quick Start

```bash
npm install
cp .env.example .env       # add DATABASE_URL (Supabase IPv4 Pooler), SUPABASE_URL, SUPABASE_SECRET_KEY
npm run db:push            # or run supabase/migrations/0001_init.sql in Supabase SQL Editor
npm run seed               # validate & seed baseline + 8-week generated history
npm test                   # run Vitest unit & integration suite
npm run verify             # submission gate: typecheck + lint + tests + production build
npm run loadtest           # run HTTP concurrency load test against running server
npm run dev                # http://localhost:3000
```

See [docs/SETUP.md](docs/SETUP.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/DATA_NOTE.md](docs/DATA_NOTE.md), [docs/RESPONSIBLE_DESIGN.md](docs/RESPONSIBLE_DESIGN.md), [docs/LOAD_TEST.md](docs/LOAD_TEST.md), [docs/MODEL_CARD.md](docs/MODEL_CARD.md), [docs/ROLE_VALIDATION_EVIDENCE.md](docs/ROLE_VALIDATION_EVIDENCE.md), [docs/OBSERVABILITY_EVIDENCE.md](docs/OBSERVABILITY_EVIDENCE.md), [docs/REAL_WORLD.md](docs/REAL_WORLD.md), [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md), and [docs/SUBMISSION_CHECKLIST.md](docs/SUBMISSION_CHECKLIST.md); observability stack in
[docs/OBSERVABILITY.md](docs/OBSERVABILITY.md); slide deck `JalGuard_Presentation.pptx` with the
full script in [docs/PRESENTATION_SCRIPT.md](docs/PRESENTATION_SCRIPT.md).
