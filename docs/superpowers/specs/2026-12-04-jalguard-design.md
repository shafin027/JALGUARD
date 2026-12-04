# JalGuard NRW Command Platform — Design Specification

**Date:** 2026-12-04  
**Repository:** `https://github.com/shafin027/JALGUARD.git`  
**Target Deployment:** Vercel (Next.js 15 App Router + Node.js Route Handlers) + Supabase (PostgreSQL + RLS-protected schema + optional Realtime)

---

## 1. Objective & Scope

Build a production-grade, human-owned **Water Loss & Leak Prioritization Command Platform** (`JalGuard`) for municipal water utility operations centers (WASA-style NRW workflows) compliant with the NeuraHack 2026 Final specification and `HACKATHON_PLAYBOOK.md`.

### Non-Negotiable Guardrails

- **Advisory Only:** No auto-dispatch, no valve control, no billing/service changes, no punitive automation.
- **Safe Language:** Use `"suspected loss"`, `"needs verification"`, `"unusual pattern"`. Never assert `"theft"`, `"fraud"`, `"illegal use proven"`, or `"confirmed leak"` from automated inference (`leak_repaired` only appears when a human closes a verified case; `illegal_connection_review` is a review category only).
- **Evidence-Bound:** Every recommendation, Bangla alert, and queue item cites stored metrics, timestamps (UTC and UTC+6), and role contributions.
- **Ground-Truth Isolation:** `ground_truth_tag` is strictly excluded from all inference, fusion, and ranking inputs and types (`offline validation only`).
- **Honest Uncertainty:** Stale, offline, missing, or conflicting data lowers confidence, surfaces caveats/role gaps, freezes stale ranks with original `obs_ts`, or emits `review_required`.

---

## 2. Architecture

```text
Data_Pack (CSV / GeoJSON / JSON)
   │
   ▼
Ingest & Validation Layer (src/server/ingest/)
   ├── Zod schema validation + quarantine log (invalid_ingest.csv -> 6/6 rejected)
   ├── Quirk normalization: "null" -> null, flags "a|b" -> string[], lang distrust
   ├── Bilingual BN/EN/Banglish TF-IDF/lexicon dedup + gazetteer (Mirpur -> review)
   └── Seeded 8-week history generator (labelled generated=true; originals untouched)
   │
   ▼
4-Role Intelligence Engine + Fusion Policy (src/server/intel/)
   ├── R1 Temporal / NRW Sentinel (robust MAD z-score, CUSUM, artifact vs physical, multi-cause)
   ├── R2 Hydraulic / Stress Analyst (pressure events, sensor feed_status, SLA/WO age, missing inflow)
   ├── R3 Citizen Signal NLP (raw vs unique cluster counts, burst intensity, unmapped/ambiguous flags)
   ├── R4 Impact Ranker (weighted EV/IM/SLA/CR score constrained by shift crew capacity)
   ├── Fusion Policy Layer (agreement boost, conflict -> verification-first, stale freeze, role gap)
   └── Fallback Ranker (resilience kill-switch -> deterministic rule ranker + manual_review)
   │
   ▼
Persistence & Resilience Layer (src/db/ + src/server/store/)
   ├── Primary: Supabase PostgreSQL via Drizzle ORM (pooler 6543 runtime, direct 5432 migrations)
   ├── Optional Supabase Client/Realtime helper (server service role strictly server-side)
   └── Degraded Read/Demo Fallback: In-memory deterministic store if DB unreachable (surfaced in /api/health)
   │
   ▼
Next.js 15 App Router & Route Handlers (src/app/)
   ├── /api/queue, /api/dmas/[id], /api/cases, /api/cases/[id]/transition
   ├── /api/ingest, /api/replay (base, A-E, reset), /api/resilience, /api/health, /api/metrics
   └── Modular UI (Monospace Brutalist Telemetry aesthetic ported from ui/index.html)
```

---

## 3. Supabase & Vercel Deployment Design

- **Database Connectivity:** Supports `DATABASE_URL` (recommended Supavisor IPv4 pooler on port `6543` for Vercel Serverless Functions) and `SUPABASE_URI` (fallback). Note that direct `db.<ref>.supabase.co:5432` resolves to IPv6-only and is unreachable from IPv4 networks and Vercel serverless runtimes; runtime and health diagnostics explicitly check and surface this without crashing the UI.
- **Security:** `DATABASE_URL`, `SUPABASE_URI`, and `SUPABASE_SERVICE_ROLE_KEY` are never prefixed with `NEXT_PUBLIC_` and never logged. SQL migration enables Row Level Security (RLS) on internal tables with no public `anon` write access; all browser mutations go through validated Next.js Route Handlers.
- **Bundled Fonts & Static Assets:** `@fontsource/silkscreen` and `@fontsource/courier-prime` bundled locally for zero-CDN runtime latency and offline reliability.
