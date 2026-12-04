# Load Testing Method & Verification

## Target Path & Design for Predictable Latency

- **Primary Read Path:** `GET /api/queue` serves pre-computed `queue_snapshot` state (`O(1)` snapshot read with zero per-request N+1 joins).
- **Secondary Read Path:** `GET /api/dmas/[id]` and `GET /api/health` validate single-DMA inspection and DB readiness.
- **Concurrency Safety:** Case transitions execute within transactional row updates and append to `case_audit`.

## k6 Load Test Script

Script location: `tests/load/queue.js`  
Workload mix: `80% GET /api/queue`, `15% GET /api/dmas/DMA-GUL-014`, `5% GET /api/health` across staged `10 → 50 → 10` VUs.

```bash
k6 run -e BASE_URL=http://localhost:3000 tests/load/queue.js
# Or against deployed Vercel URL:
k6 run -e BASE_URL=https://jalguard.vercel.app tests/load/queue.js
```

## Pass Gates

- `p95` HTTP request duration `< 250 ms`
- HTTP failure rate `< 1%`
- Zero unhandled 5xx responses under 50 concurrent VUs
