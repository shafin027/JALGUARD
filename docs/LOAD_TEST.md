# Load Testing Method & Verification

## Target Path & Design for Predictable Latency

- **Primary Read Path:** `GET /api/queue` serves pre-computed `queue_snapshot` state (`O(1)` snapshot read with zero per-request N+1 joins).
- **Secondary Read Path:** `GET /api/dmas/[id]` and `GET /api/health` validate single-DMA inspection and DB readiness.
- **Single-Flight & Probe Coalescing:** `getPlatformSnapshot()` (`src/server/store/repository.ts`) uses single-flight promise coalescing + 3 s read-through cache invalidated immediately on every mutation (`transition`, `replay`, `resilience`, `ingest`), and `testPostgresConnection()` (`src/db/index.ts`) caches/coalesces health probes so IPv6-unreachable direct Postgres URIs do not block concurrent handlers in `supabase-rest` mode.
- **Concurrency Safety:** Case transitions execute within transactional row updates (`SELECT ... FOR UPDATE` in Postgres mode) and append to `case_audit`.

## k6 & Native Load Test Scripts

Two equivalent harnesses cover the same `80% GET /api/queue`, `15% GET /api/dmas/DMA-GUL-014`, `5% GET /api/health` traffic mix:

1. **Native Node runner (always available via npm):** `src/cli/load-test.ts`

```bash
npm run loadtest http://127.0.0.1:3102
# Or against deployed Vercel URL:
npm run loadtest https://your-vercel-app.vercel.app
```

2. **k6 script (for k6 environments):** `tests/load/queue.js` (`10 → 50 → 10` VUs)

```bash
k6 run -e BASE_URL=http://localhost:3000 tests/load/queue.js
# Or against deployed Vercel URL:
k6 run -e BASE_URL=https://jalguard.vercel.app tests/load/queue.js
```

## Measured Production Benchmark (`supabase-rest` backend)

Executed against `next start -p 3102` wired to live Supabase REST (`npm run loadtest http://127.0.0.1:3102`):

| Stage   | Concurrency | Total Requests | Duration | Throughput    | p50      | p95      | p99      | Error Rate    |
| ------- | ----------- | -------------- | -------- | ------------- | -------- | -------- | -------- | ------------- |
| Stage 1 | 25          | 500            | 410 ms   | 1,220.6 req/s | 14.43 ms | 42.63 ms | 60.91 ms | 0% (`0/500`)  |
| Stage 2 | 50          | 1,000          | 459 ms   | 2,180.9 req/s | 17.51 ms | 35.52 ms | 134.7 ms | 0% (`0/1000`) |

## Pass Gates

- `p95` HTTP request duration `< 250 ms` — **PASS** (`42.63 ms` at 25 VUs, `35.52 ms` at 50 VUs)
- HTTP failure rate `< 1%` — **PASS** (`0%`)
- Zero unhandled 5xx responses under 50 concurrent VUs — **PASS** (`0` errors)

## Independent k6 Verification (2026-12-04, k6 v2, live `supabase-rest` backend)

A second, independent harness (standard `k6`, not the native runner above) was executed against
the production build (`npm run build && next start -p 3101`, live Supabase REST, seeded Data_Pack:
8 DMAs / 465 metrics). Workload: `80% GET /api/queue`, `15% GET /api/dmas/DMA-GUL-014`,
`5% GET /api/health`, staged `10 → 50 → 10` VUs over 70 s.

**First run exposed a real tail-latency defect.** When the 3 s cache expired, concurrent requests
awaited one slow upstream refresh (`p95` 424 ms, max 896 ms), which failed the documented gate:

| Run        | Requests | Throughput     | avg     | p50     | p90      | p95           | max      | Error rate | k6 verdict         |
| ---------- | -------- | -------------- | ------- | ------- | -------- | ------------- | -------- | ---------- | ------------------ |
| Before fix | 6,809    | 97.2 req/s     | 34.7 ms | 2.3 ms  | 15.2 ms  | **424.3 ms**  | 896 ms   | 0%         | threshold crossed  |
| After fix  | 7,765    | 110.7 req/s    | 4.9 ms  | 1.8 ms  | 7.5 ms   | **22.0 ms**   | 113 ms   | 0%         | PASS (exit 0)      |

Checks: `100.00% 7765/7765` succeeded (all three endpoints returned 200 throughout).

**Fix:** `getPlatformSnapshot()` now uses **stale-while-revalidate** — a stale-but-valid snapshot
is served immediately while one background refresh runs; only the very first load (cold cache)
blocks on the upstream read. Mutations still invalidate the cache immediately
(`updateSnapshotCache` on replay / transition / resilience / ingest), and the first-load
single-flight path is unchanged. Verified after the change: `tsc --noEmit` 0 errors, Vitest
33/33, ESLint `--max-warnings 0` clean, `next build` succeeds.

Reproduce:

```bash
npm run build
PORT=3101 npx next start -p 3101 &
k6 run -e BASE_URL=http://127.0.0.1:3101 tests/load/queue.js
```
