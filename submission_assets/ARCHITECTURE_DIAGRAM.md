# JALGUARD — Architecture Diagrams

Visual asset: [architecture-diagram.svg](./architecture-diagram.svg)  
Main architecture doc: [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md)

---

## 1. End-to-End Platform Architecture (Ingest → R1–R5 → Fusion → API → Console & Monitoring)

```mermaid
flowchart LR
  subgraph INGEST["1. Data_Pack & Ingest"]
    DP["Data_Pack (CSV / GeoJSON / JSON)"] --> VAL["Zod Schema + Quirk Normalizer\n(pipe flags, literal null->NULL, obs_ts)"]
    VAL -->|"6/6 invalid_ingest.csv"| QR["ingest_rejects Quarantine Log"]
    VAL -->|"Clean baseline rows"| GEN["56-Day Mulberry32 Generator\nseed=20261204 (448 generated=true rows)"]
  end

  subgraph STORE["2. 3-Tier Persistence & Caching"]
    GEN --> PG["1) Supabase PostgreSQL Pooler\n(Drizzle ORM + SELECT FOR UPDATE)"]
    PG -.->|"IPv4 / Vercel fallback"| REST["2) Supabase HTTPS REST API"]
    REST -.->|"Outage toggle / zero-config"| MEM["3) Degraded In-Memory Snapshot"]
    PG --> CACHE["Single-Flight 3s Read-Through Cache\n(invalidated on every write)"]
    REST --> CACHE
  end

  subgraph INTEL["3. Five Intelligence Roles (ground_truth_tag Excluded)"]
    CACHE --> R1["R1 Temporal / NRW Sentinel\nMedian + MAD z-score + 7d CUSUM"]
    CACHE --> R2["R2 Hydraulic / Stress Analyst\nPressure events + feed_status + SLA"]
    CACHE --> R3["R3 Citizen Signal NLP\nBN/EN/Banglish + dedup + gazetteer"]
    CACHE --> R4["R4 Impact & Constraint Ranker\nEV/IM/SLA/CR + CREW-N1 2/2 cap"]
    CACHE --> R5["R5 ML Leak-Onset Scorer (r5-logreg-v1)\nL2 LogReg, bounded +-0.08 conf"]
  end

  subgraph POLICY["4. Fusion & Kill-Switch Resilience"]
    R1 --> FUS["Fusion Policy Layer\nAgreement↑ | Conflict->review_required\nStale->freeze obs_ts | Offline->ROLE_GAP"]
    R2 --> FUS
    R3 --> FUS
    R4 --> FUS
    R5 --> FUS
    KS["Model Kill-Switch"] -.->|"modelDisabled=true"| FB["Deterministic SLA Fallback Ranker\nconf=0.30, reviewRequired=true"]
  end

  subgraph API["5. Next.js 15 Unified Serverless API (/api/*)"]
    FUS --> ROUTES["11 Route Handlers (Replaces FastAPI)\nZod 400 · State Machine 409 · no-store · X-Policy-Version"]
    FB --> ROUTES
    ROUTES --> PROM["Prometheus (/api/metrics) + pino Logs"]
  end

  subgraph UI["6. Operator UI & Grafana / Prometheus Monitoring"]
    ROUTES --> CONSOLE["Operator Console (/)\nQueue · SVG/Live OSM Map · Night-Flow Trend\nCases · Accuracy Matrix · Model Card"]
    PROM --> LIVE["In-App 5s Live Scrape Board (#docs)\nRolling Latency Chart + Route Traffic Bars"]
    PROM --> GRAF["Optional Docker Observability Profile\nPrometheus (:9090) -> Grafana (:3001)"]
  end
```

---

## 2. Case Concurrency & Advisory API Request Lifecycle

```mermaid
sequenceDiagram
  autonumber
  participant Op as Operator Console
  participant API as Next.js API (/api/cases/[id]/transition)
  participant Guard as Zod + ALLOWED_TRANSITIONS
  participant DB as Supabase (Postgres FOR UPDATE / REST)
  participant Obs as Prometheus + pino Logger

  Op->>API: POST { action, actorRole, actorName, crewId }
  API->>Guard: Validate schema + current status transition
  alt Invalid transition (e.g. OPEN -> acknowledge)
    Guard-->>Obs: recordApiRequest(409)
    API-->>Op: HTTP 409 Conflict (state preserved)
  else Valid transition (assign / acknowledge / escalate / close / reopen)
    Guard->>DB: Transactional row lock + update + append case_audit
    DB-->>API: Committed CaseRecord + invalidate snapshot cache
    API->>Obs: recordCaseTransition() + pino JSON event
    API-->>Op: HTTP 200 (X-Policy-Version, Cache-Control: no-store)
  end
```
