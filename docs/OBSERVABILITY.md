# Observability — Prometheus + Grafana Stack

JalGuard exposes real metrics; this directory ships everything needed to scrape them and chart them.

## What runs

| Component | Where | Purpose |
|---|---|---|
| App metrics endpoint | `GET /api/metrics` | Prometheus text format (`text/plain; version=0.0.4`) |
| Health endpoint | `GET /api/health` | dependency status + data counts (JSON) |
| Structured logs | stdout (pino JSON) | `ingest.rejected`, `replay.executed`, `fusion.decision`, `case.transition`, `resilience.toggled` |
| Prometheus | `observability/prometheus/prometheus.yml` | scrapes `app:3000/api/metrics` every 5 s |
| Grafana | `observability/grafana/` | provisioned datasource + dashboard (9 panels), anonymous viewer |

## Run it (one command, needs Docker)

```bash
docker compose --profile observability up --build
# app        → http://localhost:3000
# prometheus → http://localhost:9090
# grafana    → http://localhost:3001  (anonymous viewer, no login)
```

Grafana opens the **JalGuard → JalGuard — NRW Command Platform** dashboard automatically
(provisioned from `observability/grafana/dashboards/jalguard-overview.json`).

## The metrics, and what they mean

| Series | Type | What it tells an operator |
|---|---|---|
| `jalguard_http_requests_total{route,status}` | counter | traffic mix and error ratio per endpoint |
| `jalguard_queue_compute_duration_ms` | gauge | how long the last fusion/rank computation took |
| `jalguard_queue_dmas_active` | gauge | DMAs present in the current snapshot (8 in the Data_Pack) |
| `jalguard_ingest_rejects_total` | counter | cumulative rejected rows processed (6 per validation replay) |
| `jalguard_fusion_decisions_total` | counter | how many fusion decisions were recorded |
| `jalguard_case_transitions_total` | counter | human case actions (assign/acknowledge/escalate/close) |
| `jalguard_model_disabled` | gauge | 1 = kill-switch active (fallback ranker + review_required) |
| `jalguard_backend_mode{mode}` | gauge | which persistence path is live (`postgres` / `supabase-rest` / `degraded-memory`) |

## Dashboard panels

1. **Ingest rejects (quarantined)** — cumulative rejected rows (should step by 6 per validation run).
2. **Fusion decisions** — policy evaluations over time.
3. **Queue compute (ms)** — green < 50 ms, red > 200 ms.
4. **Intelligence mode** — `NORMAL` / `FALLBACK` (kill switch).
5. **API request rate by route** — the queue is the hot read path.
6. **DMAs in queue snapshot** — should stay at 8.
7. **HTTP responses by status** — a 5xx trace is an incident; load-test gate is 0 % errors.
8. **Case transitions (cumulative)** — audit volume.
9. **Backend mode** — current persistence path.

## Verification status (2026-12-04)

- **Prometheus: verified live.** `prometheus v3.16` was started against the running app:
  `up{job="jalguard-app"} = 1`, all **8** `jalguard_*` series scraped
  (`jalguard_ingest_rejects_total`, `jalguard_queue_dmas_active = 8`, …). Queries returned data.
- **Grafana: provisioned, not executed locally.** The dashboard JSON and provisioning YAML are
  validated, and the compose profile wires them; this Mac has **no Docker and only ~800 MB free**
  (Grafana install needs ~822 MB), so the UI was not started here. First `docker compose --profile
  observability up` is the smoke test.
- **No-Docker equivalent:** `curl /api/metrics` + `/api/health` + `grep '"event"'` on the server log
  — captured in `docs/OBSERVABILITY_EVIDENCE.md`.

## Honest note on the load test

`k6` measured the read path (7,765 requests, p95 **22 ms**, 0 % errors) after fixing a
stale-while-revalidate cache; scrape interval (5 s) is far slower than request rate, so scraping
does not disturb the queue path.
