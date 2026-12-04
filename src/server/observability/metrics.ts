interface MetricsCounters {
  requestsByRoute: Map<string, number>;
  ingestRejectsTotal: number;
  fusionDecisionsTotal: number;
  caseTransitionsTotal: number;
  lastComputeMs: number;
}

const globalMetrics = globalThis as unknown as { __jalguardMetrics?: MetricsCounters };

function getCounters(): MetricsCounters {
  if (!globalMetrics.__jalguardMetrics) {
    globalMetrics.__jalguardMetrics = {
      requestsByRoute: new Map<string, number>(),
      ingestRejectsTotal: 6,
      fusionDecisionsTotal: 0,
      caseTransitionsTotal: 0,
      lastComputeMs: 4,
    };
  }
  return globalMetrics.__jalguardMetrics;
}

export function recordApiRequest(route: string, status: number): void {
  const counters = getCounters();
  const key = `${route}|${status}`;
  counters.requestsByRoute.set(key, (counters.requestsByRoute.get(key) ?? 0) + 1);
}

export function recordIngestRejects(count: number): void {
  getCounters().ingestRejectsTotal += count;
}

export function recordFusionDecisions(count: number): void {
  getCounters().fusionDecisionsTotal += count;
}

export function recordCaseTransition(): void {
  getCounters().caseTransitionsTotal += 1;
}

export function recordComputeDurationMs(ms: number): void {
  getCounters().lastComputeMs = Math.max(1, Math.round(ms));
}

export function renderPrometheusMetrics(params: {
  backendMode: string;
  modelDisabled: boolean;
  queueLength: number;
  rejectsCount: number;
}): string {
  const c = getCounters();
  const lines: string[] = [
    "# HELP jalguard_http_requests_total Total HTTP API requests by route and status",
    "# TYPE jalguard_http_requests_total counter",
  ];

  for (const [key, value] of c.requestsByRoute.entries()) {
    const [route, status] = key.split("|");
    lines.push(`jalguard_http_requests_total{route="${route}",status="${status}"} ${value}`);
  }

  lines.push(
    "# HELP jalguard_ingest_rejects_total Total quarantined invalid ingest rows",
    "# TYPE jalguard_ingest_rejects_total counter",
    `jalguard_ingest_rejects_total ${Math.max(c.ingestRejectsTotal, params.rejectsCount)}`,
    "# HELP jalguard_fusion_decisions_total Total fusion policy evaluations",
    "# TYPE jalguard_fusion_decisions_total counter",
    `jalguard_fusion_decisions_total ${c.fusionDecisionsTotal}`,
    "# HELP jalguard_case_transitions_total Total human-owned case transitions",
    "# TYPE jalguard_case_transitions_total counter",
    `jalguard_case_transitions_total ${c.caseTransitionsTotal}`,
    "# HELP jalguard_queue_compute_duration_ms Last queue/fusion compute latency in ms",
    "# TYPE jalguard_queue_compute_duration_ms gauge",
    `jalguard_queue_compute_duration_ms ${c.lastComputeMs}`,
    "# HELP jalguard_queue_dmas_active Number of DMAs currently in queue snapshot",
    "# TYPE jalguard_queue_dmas_active gauge",
    `jalguard_queue_dmas_active ${params.queueLength}`,
    "# HELP jalguard_model_disabled Whether intelligence kill-switch is active (1 = fallback mode)",
    "# TYPE jalguard_model_disabled gauge",
    `jalguard_model_disabled ${params.modelDisabled ? 1 : 0}`,
    "# HELP jalguard_backend_mode Active persistence backend mode (1 = active)",
    "# TYPE jalguard_backend_mode gauge",
    `jalguard_backend_mode{mode="${params.backendMode}"} 1`,
  );

  return `${lines.join("\n")}\n`;
}
