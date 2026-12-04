import { loadLocalEnv } from "./env";
loadLocalEnv();

interface LoadSummary {
  baseUrl: string;
  totalRequests: number;
  concurrency: number;
  errors: number;
  errorRatePct: number;
  durationMs: number;
  rps: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number((sorted[idx] ?? 0).toFixed(2));
}

async function runStage(
  baseUrl: string,
  concurrency: number,
  requestsPerWorker: number,
): Promise<LoadSummary> {
  const latencies: number[] = [];
  let errors = 0;
  const startAll = performance.now();

  const worker = async () => {
    for (let i = 0; i < requestsPerWorker; i++) {
      const roll = (i * 17) % 20;
      const endpoint =
        roll < 16 ? "/api/queue" : roll < 19 ? "/api/dmas/DMA-GUL-014" : "/api/health";
      const t0 = performance.now();
      try {
        const res = await fetch(`${baseUrl}${endpoint}`, {
          cache: "no-store",
          signal: AbortSignal.timeout(8000),
        });
        await res.arrayBuffer();
        if (!res.ok) errors++;
      } catch {
        errors++;
      }
      latencies.push(performance.now() - t0);
    }
  };

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const durationMs = Math.max(1, performance.now() - startAll);
  latencies.sort((a, b) => a - b);
  const totalRequests = concurrency * requestsPerWorker;

  return {
    baseUrl,
    totalRequests,
    concurrency,
    errors,
    errorRatePct: Number(((errors / totalRequests) * 100).toFixed(2)),
    durationMs: Math.round(durationMs),
    rps: Number(((totalRequests / durationMs) * 1000).toFixed(1)),
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
  };
}

async function main() {
  const baseUrl = process.argv[2] ?? process.env.BASE_URL ?? "http://127.0.0.1:3102";
  const stage25 = await runStage(baseUrl, 25, 20);
  const stage50 = await runStage(baseUrl, 50, 20);
  console.log(JSON.stringify({ stage25, stage50 }, null, 2));
  if (stage25.errorRatePct > 1 || stage50.errorRatePct > 1) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
