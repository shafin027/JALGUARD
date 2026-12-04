# JalGuard Architecture & Data Flow

## System Diagram

```mermaid
flowchart LR
  DP["Data_Pack (CSV / GeoJSON / JSON)"] --> ING["Ingest & Validation (Zod + Normalizers)"]
  ING -->|"6/6 invalid rejected"| QR["ingest_rejects Quarantine Log"]
  ING -->|"Valid + 56d generated=true"| ST["Persistence (Supabase Postgres / REST / Fallback)"]

  ST --> R1["R1 Temporal / NRW Sentinel"]
  ST --> R2["R2 Hydraulic / Stress Analyst"]
  ST --> R3["R3 Citizen Signal NLP"]
  ST --> R4["R4 Impact & Constraint Ranker"]

  R1 --> FUS["Fusion Policy Layer"]
  R2 --> FUS
  R3 --> FUS
  R4 --> FUS
  KIL["Model Kill-Switch"] -.->|"Fallback mode"| FB["Deterministic SLA Fallback Ranker"]

  FUS --> SNAP["queue_snapshot + fusion_log"]
  FB --> SNAP
  SNAP --> API["Next.js Route Handlers (/api/*)"]
  API --> UI["JalGuard Operator Console"]
  API --> OBS["pino JSON logs + /api/health + /api/metrics"]
```

## Intelligence Roles & Fusion Rules

1. **R1 Temporal / NRW Sentinel (`src/server/intel/r1-temporal.ts`)**: Computes robust median/MAD z-score and 7-day CUSUM on night flow (`night_flow_kl_h`) and apparent loss (`inflow_kl - metered_consumption_kl`). Identifies negative apparent loss with flat night flow as `billing_artifact` and tracks day-over-day metered+inflow jumps with stable night flow as simultaneous `heat_demand_surge`.
2. **R2 Hydraulic / Stress Analyst (`src/server/intel/r2-hydraulic.ts`)**: Evaluates `pressure_events`, `feed_overlays` (`live`, `stale`, `offline`), partial `inflow_kl` completeness, and open `work_orders` SLA urgency.
3. **R3 Citizen Signal NLP (`src/server/intel/r3-citizen.ts`)**: Re-detects Bangla/English/Banglish text ignoring unreliable labels, applies bilingual-lexicon cosine deduplication (`Scenario B`: 10 raw → 6 unique), resolves missing `dma_id_hint` via `landmark_gazetteer.csv`, and sends ambiguous locations (`Mirpur` alone) to review.
4. **R4 Impact & Constraint Ranker (`src/server/intel/r4-ranker.ts`)**: Scores `EV`, `IM`, `SLA`, `CR` using `src/lib/policy.json` weights, proximity to `critical_sites`, and shift crew availability (`crews.csv`).
5. **Fusion Policy (`src/server/intel/fusion.ts`)**: Combines roles, lowers confidence on report-vs-SCADA conflict (`review_required`), freezes stale ranks at original `obs_ts`, surfaces offline role gaps, and never leaks `ground_truth_tag`.
