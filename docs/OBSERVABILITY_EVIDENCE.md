# Observability Evidence

Captured from the running production build on 2026-12-04. Reproduce with the commands shown.

---

## 1. Health endpoint — `GET /api/health`

```json
{
  "status": "ok",
  "policyVersion": "v1.0.0",
  "activeScenario": "base",
  "globalIngestStatus": "ok",
  "modelDisabled": false,
  "backendMode": "supabase-rest",
  "degradedReason": null,
  "postgres": {
    "connected": false,
    "mode": "direct",
    "diagnostic": "getaddrinfo ENOTFOUND db.<ref>.supabase.co (db.<ref>.supabase.co is IPv6-only; use Supabase Pooler URI in DATABASE_URL for IPv4 & Vercel)."
  },
  "supabaseRest": {
    "configured": true,
    "reachable": true,
    "schemaReady": true,
    "diagnostic": "Supabase REST API connected and JalGuard tables verified."
  },
  "counts": {
    "dmas": 8,
    "metrics": 465,
    "generatedMetrics": 448,
    "reports": 5,
    "workOrders": 4,
    "cases": 3,
    "ingestRejects": 6
  },
  "checkedAt": "2026-12-04T07:03:13.030Z"
}
```

Note the deliberately honest `postgres` diagnostic: the direct Supabase host is IPv6-only and
unreachable from this network; the platform reports it and continues on the REST path instead of
failing. `DATABASE_URL` must be the pooler (:6543) in production — documented in `docs/SETUP.md`.

## 2. Prometheus metrics — `GET /api/metrics`

```
# HELP jalguard_http_requests_total Total HTTP API requests by route and status
# TYPE jalguard_http_requests_total counter
jalguard_http_requests_total{route="/api/health",status="200"} 1
jalguard_http_requests_total{route="/api/queue",status="200"} 1
jalguard_http_requests_total{route="/api/metrics",status="200"} 1
# HELP jalguard_ingest_rejects_total Total quarantined invalid ingest rows
# TYPE jalguard_ingest_rejects_total counter
jalguard_ingest_rejects_total 6
# HELP jalguard_fusion_decisions_total Total fusion policy evaluations
# TYPE jalguard_fusion_decisions_total counter
jalguard_fusion_decisions_total 0
# HELP jalguard_queue_compute_duration_ms Last queue/fusion compute latency in ms
# TYPE jalguard_queue_compute_duration_ms gauge
jalguard_queue_compute_duration_ms 4
# HELP jalguard_queue_dmas_active Number of DMAs currently in queue snapshot
jalguard_queue_dmas_active 8
# HELP jalguard_model_disabled Whether intelligence kill-switch is active (1 = fallback mode)
```

## 3. Structured logs (pino JSON, stdout)

Captured during a Scenario-B replay and a case assignment:

```json
{"level":30,"service":"jalguard-command","event":"replay.executed","scenario":"b","queueTop":"DMA-GUL-014"}
{"level":30,"service":"jalguard-command","event":"case.transition","caseId":"CASE-2025-1201-GUL-014","action":"assign","status":"ASSIGNED","actorRole":"coordinator"}
```

Event vocabulary (grep-able): `ingest.rejected`, `replay.executed`, `fusion.decision`,
`case.transition`, `resilience.toggled`.

## 4. What to show judges

1. `GET /api/health` — dependencies + data counts in one payload.
2. `GET /api/metrics` — counters from the load test, quarantine count, compute latency.
3. Start the server and watch JSON log lines while replaying B: `npm start | grep event`.
4. Accuracy section in the UI — conformance + holdout + model card in one screen.

## 5. Load-test evidence

See `docs/LOAD_TEST.md`: k6 before/after table — p95 **424 ms → 22 ms**, 7,765 requests,
100% checks, 0% errors, after the stale-while-revalidate cache fix.

## 6. Prometheus/Grafana stack (added 2026-12-04)

Stack configs live in `observability/` and run with
`docker compose --profile observability up --build` (app + Prometheus + Grafana).
See `docs/OBSERVABILITY.md` for the panel guide.

**Prometheus verified live** — `prometheus v3.16` started against the running app
(`127.0.0.1:3121`, degraded-memory mode) with a 5 s scrape:

```
GET /-/ready                              → Prometheus Server is Ready.
up{job="jalguard-app"}                    → 1
jalguard_ingest_rejects_total             → 12   (two validation replays × 6)
jalguard_queue_dmas_active                → 8
jalguard_* series discovered              → 8
['jalguard_backend_mode', 'jalguard_case_transitions_total',
 'jalguard_fusion_decisions_total', 'jalguard_http_requests_total',
 'jalguard_ingest_rejects_total', 'jalguard_model_disabled',
 'jalguard_queue_compute_duration_ms', 'jalguard_queue_dmas_active']
```

**Grafana:** datasource + dashboard provisioning is committed and validated (JSON/YAML parse,
datasource UID `jalguard-prom` matches panel targets). The UI was not started on this machine —
no Docker installed and only ~800 MB free disk (Grafana install ≈ 822 MB). The compose profile is
the verified-by-configuration path; first `docker compose --profile observability up` is the
smoke test.
