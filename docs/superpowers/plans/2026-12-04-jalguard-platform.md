# JalGuard Platform Implementation Plan

> **For agentic workers:** Implementation follows `gravitas-typescript` strict rules (`tsc --noEmit`, `eslint`, `vitest run`, `next build` must all pass after final edits).

**Goal:** Transform the static `ui/index.html` JalGuard prototype into a super-professional, modular, Vercel-deployable Next.js 15 + TypeScript + Supabase Postgres full-stack application implementing the full NeuraHack 2026 NRW Command Platform specification.

**Architecture:** Modular Next.js App Router (`src/app/`), pure TypeScript 4-role intelligence + fusion engine (`src/server/intel/`), Data_Pack ingest & quarantine (`src/server/ingest/`), Drizzle ORM + Supabase SQL migration (`src/db/`, `supabase/migrations/`), resilient store with automatic degraded-mode fallback (`src/server/store/`), and Nomi-inspired grayscale pixel operator console (`src/components/`).

**Tech Stack:** Next.js 15, React 19, TypeScript (strict), Tailwind CSS v4, `@fontsource/silkscreen`, `@fontsource/courier-prime`, Zod, Drizzle ORM, `postgres` (`postgres-js`), `@supabase/supabase-js`, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-jalguard-design.md`

---

## Task Breakdown

### Task 1: Project Scaffold & Tooling

- `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `eslint.config.mjs`, `.prettierrc`, `vitest.config.ts`, `vercel.json`, `.env.example`, `.gitignore` updates.
- Verify `tsc --noEmit` works on base scaffold.

### Task 2: Database Schema, Supabase SQL Migration & Resilient Store

- `src/db/schema.ts`: Drizzle tables (`dma_master`, `crews`, `critical_sites`, `landmark_gazetteer`, `pressure_events`, `dma_metrics`, `feed_overlays`, `citizen_reports`, `work_orders`, `cases`, `case_audit`, `queue_snapshot`, `ingest_rejects`, `fusion_log`, `system_state`).
- `src/db/index.ts`, `drizzle.config.ts`, `supabase/migrations/0001_init.sql` (including RLS policies locking down direct anon writes).
- `src/lib/supabase/client.ts` & `src/lib/supabase/server.ts`.
- `src/server/store/`: Unified repository supporting Supabase Postgres when reachable and deterministic in-memory fallback (with `degraded` health reporting) when DB is unreachable.

### Task 3: Data_Pack Ingest, Quirk Normalizers, Quarantine & 8-Week Generator

- `src/lib/types.ts`, `src/lib/schemas.ts` (Zod schemas matching `Data_Pack/schemas/*.json`), `src/lib/time.ts` (UTC + UTC+6 formatting), `src/lib/policy.json`.
- `src/server/ingest/csv.ts`, `src/server/ingest/normalize.ts`, `src/server/ingest/history-generator.ts`, `src/server/ingest/loader.ts`.
- Verify `invalid_ingest.csv` rejects 6/6 rows with explicit row index and violation reasons.

### Task 4: 4-Role Intelligence Engine, Fusion Policy & Scenario A–E Replay

- `src/server/intel/r1-temporal.ts` (MAD z-score, CUSUM, artifact vs physical loss, combined stress multi-cause).
- `src/server/intel/r2-hydraulic.ts` (pressure events, sensor feed_status, missing inflow penalty, SLA/WO age).
- `src/server/intel/r3-citizen.ts` (BN/EN/Banglish normalization, language distrust, bilingual lexicon + TF-IDF cosine dedup, gazetteer longest-match + Mirpur ambiguity review flag).
- `src/server/intel/r4-ranker.ts` (weighted EV/IM/SLA/CR under crew shift constraints).
- `src/server/intel/fusion.ts` (agreement/conflict policy, `review_required`, Scenario C stale freeze at `obs_ts`, role gap surfacing).
- `src/server/intel/fallback-ranker.ts` (kill-switch fallback ranker).
- `src/server/intel/engine.ts` & `src/server/replay/scenarios.ts` (Baseline, A, B, C, D, E, Reset, Holdout self-test).

### Task 5: Observability, API Route Handlers & CLI Scripts

- `src/server/observability/logger.ts` & `src/server/observability/metrics.ts` (structured JSON logs + Prometheus `/api/metrics`).
- Route handlers: `/api/health`, `/api/metrics`, `/api/queue`, `/api/dmas/[id]`, `/api/cases`, `/api/cases/[id]/transition`, `/api/ingest`, `/api/replay`, `/api/resilience`, `/api/holdout`.
- CLI scripts (`src/cli/seed.ts`, `src/cli/replay.ts`, `src/cli/validate.ts`) + `npm run db:push` / `npm run db:seed` / `npm run replay`.

### Task 6: Modular Operator UI (Ported & Upgraded from `ui/index.html`)

- `src/app/layout.tsx`, `src/app/globals.css` (Tailwind v4 + custom brutalist telemetry tokens + local Silkscreen & Courier Prime fonts).
- Components in `src/components/`: `HeaderBar.tsx`, `HeroSentinel.tsx`, `MascotCanvas.tsx`, `CommandQueue.tsx`, `CaseWorkflow.tsx`, `BanglaAlertCard.tsx`, `FusionPolicyPanel.tsx`, `DmaSignalsBoard.tsx`, `DmaTopologyMap.tsx`, `IngestQuarantinePanel.tsx`, `RunbookPanel.tsx`, `JalGuardConsole.tsx`.
- Keep `ui/index.html` intact or clearly note its replacement while keeping root `/` serving the live interactive JalGuard console.

### Task 7: Verification Suite, Documentation & GitHub Push

- Unit & integration tests in `tests/unit/` and `tests/integration/` covering: `invalid_ingest.csv` 6/6, `ground_truth_tag` isolation, Scenario A–E assertions, holdout `BRD-005`/`UTT-011`, case workflow audit & owner preservation, model kill-switch fallback, and guardrail wording grep.
- Complete documentation: `README.md`, `docs/SETUP.md`, `docs/ARCHITECTURE.md`, `docs/DATA_NOTE.md`, `docs/RESPONSIBLE_DESIGN.md`, `docs/LOAD_TEST.md`, plus `tests/load/queue.js` (k6 script).
- Run `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`, live curl smoke checks against `next start`, and push to `origin main` (`https://github.com/shafin027/JALGUARD.git`).
