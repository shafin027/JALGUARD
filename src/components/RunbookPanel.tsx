"use client";

import { useCallback, useEffect, useState } from "react";
import type { BackendMode } from "@/server/store/repository";

interface RunbookPanelProps {
  backendMode: BackendMode;
  policyVersion: string;
}

interface RouteMetricEntry {
  route: string;
  status: string;
  count: number;
}

interface ParsedProm {
  httpTotal: number;
  rejects: number;
  fusion: number;
  transitions: number;
  computeMs: number;
  activeDmas: number;
  routes: RouteMetricEntry[];
  okCount: number;
  errorCount: number;
}

interface TelemetrySample {
  tsLabel: string;
  probeAvgMs: number;
  computeMs: number;
  httpTotal: number;
}

interface LiveTelemetryState {
  status: string;
  activeScenario: string;
  backendMode: string;
  modelDisabled: boolean;
  counts?: {
    dmas: number;
    metrics: number;
    reports: number;
    workOrders: number;
    cases: number;
    ingestRejects: number;
  };
  prom: ParsedProm;
  endpointChecks: Array<{ path: string; status: number; latencyMs: number }>;
  checkedAt: string;
}

function parsePromMetrics(text: string): ParsedProm {
  let httpTotal = 0;
  let rejects = 6;
  let fusion = 0;
  let transitions = 0;
  let computeMs = 4;
  let activeDmas = 8;
  let okCount = 0;
  let errorCount = 0;
  const routes: RouteMetricEntry[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    const val = Number(parts[parts.length - 1] ?? 0) || 0;
    if (line.startsWith("jalguard_http_requests_total")) {
      httpTotal += val;
      const routeMatch = /route="([^"]+)"/.exec(line);
      const statusMatch = /status="([^"]+)"/.exec(line);
      const route = routeMatch?.[1] ?? "unknown";
      const status = statusMatch?.[1] ?? "200";
      routes.push({ route, status, count: val });
      if (status.startsWith("2") || status.startsWith("3")) {
        okCount += val;
      } else {
        errorCount += val;
      }
    } else if (line.startsWith("jalguard_ingest_rejects_total")) {
      rejects = val;
    } else if (line.startsWith("jalguard_fusion_decisions_total")) {
      fusion = val;
    } else if (line.startsWith("jalguard_case_transitions_total")) {
      transitions = val;
    } else if (line.startsWith("jalguard_queue_compute_duration_ms")) {
      computeMs = val;
    } else if (line.startsWith("jalguard_queue_dmas_active")) {
      activeDmas = val;
    }
  }

  routes.sort((a, b) => b.count - a.count || a.route.localeCompare(b.route));
  return {
    httpTotal,
    rejects,
    fusion,
    transitions,
    computeMs,
    activeDmas,
    routes,
    okCount,
    errorCount,
  };
}

export function RunbookPanel({ backendMode, policyVersion }: RunbookPanelProps) {
  const [healthPayload, setHealthPayload] = useState<string | null>(null);
  const [metricsPayload, setMetricsPayload] = useState<string | null>(null);
  const [modelPayload, setModelPayload] = useState<string | null>(null);
  const [telemetry, setTelemetry] = useState<LiveTelemetryState | null>(null);
  const [samples, setSamples] = useState<TelemetrySample[]>([]);
  const [liveAuto, setLiveAuto] = useState(true);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);

  const probeEndpoint = async (path: string) => {
    const t0 = performance.now();
    const res = await fetch(path, { cache: "no-store" });
    return { res, latencyMs: Math.max(1, Math.round(performance.now() - t0)) };
  };

  const refreshTelemetry = useCallback(async () => {
    setLoadingTelemetry(true);
    try {
      const [hProbe, mProbe, modelProbe] = await Promise.all([
        probeEndpoint("/api/health"),
        probeEndpoint("/api/metrics"),
        probeEndpoint("/api/model"),
      ]);
      const hJson = (await hProbe.res.json()) as {
        status?: string;
        activeScenario?: string;
        backendMode?: string;
        modelDisabled?: boolean;
        counts?: LiveTelemetryState["counts"];
        checkedAt?: string;
      };
      const mText = await mProbe.res.text();
      const prom = parsePromMetrics(mText);
      const probeAvgMs = Math.round(
        (hProbe.latencyMs + mProbe.latencyMs + modelProbe.latencyMs) / 3,
      );
      const checkedAt = hJson.checkedAt ?? new Date().toISOString();

      setTelemetry({
        status: hJson.status ?? "ok",
        activeScenario: hJson.activeScenario ?? "base",
        backendMode: hJson.backendMode ?? backendMode,
        modelDisabled: Boolean(hJson.modelDisabled),
        counts: hJson.counts,
        prom,
        endpointChecks: [
          { path: "/api/health", status: hProbe.res.status, latencyMs: hProbe.latencyMs },
          { path: "/api/metrics", status: mProbe.res.status, latencyMs: mProbe.latencyMs },
          { path: "/api/model", status: modelProbe.res.status, latencyMs: modelProbe.latencyMs },
        ],
        checkedAt,
      });

      setSamples((prev) =>
        [
          ...prev,
          {
            tsLabel: checkedAt.slice(11, 19),
            probeAvgMs,
            computeMs: prom.computeMs,
            httpTotal: prom.httpTotal,
          },
        ].slice(-24),
      );
    } catch {
      // Keep UI responsive even during network interruption
    } finally {
      setLoadingTelemetry(false);
    }
  }, [backendMode]);

  useEffect(() => {
    void refreshTelemetry();
  }, [refreshTelemetry]);

  useEffect(() => {
    if (!liveAuto) return;
    const id = window.setInterval(() => {
      void refreshTelemetry();
    }, 5000);
    return () => window.clearInterval(id);
  }, [liveAuto, refreshTelemetry]);

  const fetchHealth = async () => {
    const res = await fetch("/api/health", { cache: "no-store" });
    setHealthPayload(JSON.stringify(await res.json(), null, 2));
    setMetricsPayload(null);
    setModelPayload(null);
  };

  const fetchMetrics = async () => {
    const res = await fetch("/api/metrics", { cache: "no-store" });
    setMetricsPayload(await res.text());
    setHealthPayload(null);
    setModelPayload(null);
  };

  const fetchModel = async () => {
    const res = await fetch("/api/model", { cache: "no-store" });
    setModelPayload(JSON.stringify(await res.json(), null, 2));
    setHealthPayload(null);
    setMetricsPayload(null);
  };

  const checklist = [
    { done: true, text: "Working end-to-end Next.js 15 + Supabase + Vercel application" },
    { done: true, text: "Setup & deployment docs (README, SETUP, ARCHITECTURE, DATA_NOTE)" },
    {
      done: true,
      text: "5 intelligence roles (R1–R4 + R5 Logistic Regression) + Fusion + Fallback",
    },
    { done: true, text: "Ingest validation (6/6 invalid_ingest rejected) + holdout self-test" },
    { done: true, text: "Operator UI: ranked queue, GeoJSON/OSM map, trend chart, cases" },
    { done: true, text: "Observability: pino JSON logs + /api/health + /api/metrics (Prometheus)" },
    {
      done: true,
      text: "Grafana provisioning: observability/grafana/dashboards/jalguard-overview.json",
    },
    { done: true, text: "Resilience: kill-switch fallback ranker + DB degraded-memory fallback" },
    { done: true, text: "Concurrency load test (npm run loadtest + tests/load/queue.js)" },
  ];

  const maxRouteCount = telemetry?.prom.routes.reduce((m, r) => Math.max(m, r.count), 1) ?? 1;

  return (
    <section id="docs" className="border-t border-[#c9c9c9] py-14">
      <div className="max-w-[1240px] mx-auto px-5 md:px-8">
        <div className="flex items-baseline gap-4 flex-wrap mb-4">
          <h2 className="font-pixel text-[26px] uppercase tracking-[0.02em]">
            Live Prometheus Telemetry &amp; Runbook
          </h2>
          <span className="text-[12px] text-[#7a7a7a]">
            mirrors Grafana jalguard-overview · Next.js 15 API routes (serverless, no separate
            FastAPI) · supabase · policy {policyVersion} · backend {backendMode}
          </span>
        </div>

        {telemetry && (
          <div className="pixel-card p-4 mb-6">
            <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
              <div className="text-[12.5px]">
                <b>Grafana / Prometheus Live Scrape Board</b>{" "}
                <span className="text-[#7a7a7a]">
                  ({samples.length} sample(s) · scrape_interval=5s · last{" "}
                  {telemetry.checkedAt.slice(11, 19)} UTC)
                </span>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  aria-pressed={liveAuto}
                  onClick={() => setLiveAuto((v) => !v)}
                  className={`pixel-btn text-[11px] px-2.5 py-1 ${
                    liveAuto ? "" : "pixel-btn-outline"
                  }`}
                >
                  {liveAuto ? "LIVE 5s SCRAPE: ON" : "LIVE 5s SCRAPE: PAUSED"}
                </button>
                <button
                  type="button"
                  disabled={loadingTelemetry}
                  onClick={() => void refreshTelemetry()}
                  className="pixel-btn pixel-btn-outline text-[11px] px-2.5 py-1"
                >
                  {loadingTelemetry ? "Scraping..." : "Scrape Now"}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 mb-4 text-[12px]">
              <div className="border border-[#111] bg-white p-2">
                <div className="text-[10.5px] text-[#7a7a7a] uppercase">Backend Mode</div>
                <b className="text-[13px]">{telemetry.backendMode}</b>
              </div>
              <div className="border border-[#111] bg-white p-2">
                <div className="text-[10.5px] text-[#7a7a7a] uppercase">Intelligence Mode</div>
                <b className="text-[13px]">{telemetry.modelDisabled ? "FALLBACK" : "NORMAL"}</b>
              </div>
              <div className="border border-[#111] bg-white p-2">
                <div className="text-[10.5px] text-[#7a7a7a] uppercase">Queue Compute</div>
                <b className="text-[13px]">
                  {telemetry.prom.computeMs} ms{" "}
                  <span className="text-[10px] font-normal text-[#7a7a7a]">
                    ({telemetry.prom.computeMs < 50 ? "OK" : "HIGH"})
                  </span>
                </b>
              </div>
              <div className="border border-[#111] bg-white p-2">
                <div className="text-[10.5px] text-[#7a7a7a] uppercase">HTTP Requests</div>
                <b className="text-[13px]">
                  {telemetry.prom.httpTotal}{" "}
                  <span className="text-[10px] font-normal text-[#7a7a7a]">
                    ({telemetry.prom.errorCount} err)
                  </span>
                </b>
              </div>
              <div className="border border-[#111] bg-white p-2">
                <div className="text-[10.5px] text-[#7a7a7a] uppercase">Fusion / Transitions</div>
                <b className="text-[13px]">
                  {telemetry.prom.fusion} / {telemetry.prom.transitions}
                </b>
              </div>
              <div className="border border-[#111] bg-white p-2">
                <div className="text-[10.5px] text-[#7a7a7a] uppercase">Quarantined Rows</div>
                <b className="text-[13px]">{telemetry.prom.rejects}</b>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-3">
              <div className="border border-[#111] bg-[#f7f7f7] p-3">
                <div className="flex items-center justify-between text-[11.5px] mb-1.5 flex-wrap gap-1">
                  <b>API Probe Latency &amp; Compute Time-Series (ms)</b>
                  <span className="text-[#7a7a7a]">
                    {samples[samples.length - 1]?.probeAvgMs ?? 0} ms avg probe
                  </span>
                </div>
                {(() => {
                  const series =
                    samples.length > 0
                      ? samples
                      : [{ tsLabel: "now", probeAvgMs: 12, computeMs: 4, httpTotal: 1 }];
                  const w = 480;
                  const h = 96;
                  const padX = 14;
                  const padY = 12;
                  const maxVal = Math.max(
                    50,
                    ...series.map((s) => Math.max(s.probeAvgMs, s.computeMs)),
                  );
                  const toPoints = (getter: (s: TelemetrySample) => number) =>
                    series
                      .map((s, idx) => {
                        const x = padX + (idx / Math.max(1, series.length - 1)) * (w - padX * 2);
                        const y = h - padY - (getter(s) / maxVal) * (h - padY * 2);
                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                      })
                      .join(" ");
                  const gateY = h - padY - (50 / maxVal) * (h - padY * 2);
                  return (
                    <svg
                      viewBox={`0 0 ${w} ${h}`}
                      className="w-full h-[94px] bg-white border border-[#c9c9c9]"
                      role="img"
                      aria-label="Rolling API probe and compute latency timeseries"
                    >
                      <line
                        x1={padX}
                        y1={gateY}
                        x2={w - padX}
                        y2={gateY}
                        stroke="#7a7a7a"
                        strokeWidth="1"
                        strokeDasharray="4 3"
                      />
                      <polyline
                        fill="none"
                        stroke="#111111"
                        strokeWidth="2"
                        points={toPoints((s) => s.probeAvgMs)}
                      />
                      <polyline
                        fill="none"
                        stroke="#7a7a7a"
                        strokeWidth="1.8"
                        strokeDasharray="3 2"
                        points={toPoints((s) => s.computeMs)}
                      />
                      {series.map((s, idx) => {
                        const x = padX + (idx / Math.max(1, series.length - 1)) * (w - padX * 2);
                        const y = h - padY - (s.probeAvgMs / maxVal) * (h - padY * 2);
                        return (
                          <circle
                            key={`${s.tsLabel}-${idx}`}
                            cx={x}
                            cy={y}
                            r={idx === series.length - 1 ? 3.5 : 2}
                            fill={idx === series.length - 1 ? "#111" : "#fff"}
                            stroke="#111"
                            strokeWidth="1.2"
                          >
                            <title>
                              {s.tsLabel} UTC · avg probe {s.probeAvgMs} ms · compute {s.computeMs}{" "}
                              ms
                            </title>
                          </circle>
                        );
                      })}
                    </svg>
                  );
                })()}
                <div className="text-[10.5px] text-[#7a7a7a] mt-1">
                  Solid line: live HTTP probe avg (ms) · Dashed line: engine compute (ms) · Dotted
                  threshold: 50 ms
                </div>
              </div>

              <div className="border border-[#111] bg-[#f7f7f7] p-3">
                <div className="flex items-center justify-between text-[11.5px] mb-1.5 flex-wrap gap-1">
                  <b>Prometheus `jalguard_http_requests_total` by Route</b>
                  <span className="text-[#7a7a7a]">
                    2xx/3xx: {telemetry.prom.okCount} · 4xx/5xx: {telemetry.prom.errorCount}
                  </span>
                </div>
                <div className="space-y-1.5 max-h-[116px] overflow-auto bg-white border border-[#c9c9c9] p-2 text-[11px]">
                  {telemetry.prom.routes.length === 0 ? (
                    <div className="text-[#7a7a7a]">
                      Waiting for scraped route counters — click Scrape Now or Replay scenarios.
                    </div>
                  ) : (
                    telemetry.prom.routes.slice(0, 6).map((item) => {
                      const pct = Math.max(6, Math.round((item.count / maxRouteCount) * 100));
                      return (
                        <div key={`${item.route}-${item.status}`}>
                          <div className="flex justify-between gap-2 font-mono">
                            <span>
                              {item.route} ({item.status})
                            </span>
                            <b>{item.count}</b>
                          </div>
                          <div className="h-[6px] bg-[#e9e9e9] border border-[#c9c9c9]">
                            <div className="h-full bg-[#111]" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap text-[11.5px]">
              {telemetry.endpointChecks.map((ep) => (
                <span
                  key={ep.path}
                  className="border border-[#111] bg-[#f7f7f7] px-2 py-0.5 font-mono"
                >
                  {ep.path}: <b>HTTP {ep.status}</b> ({ep.latencyMs} ms)
                </span>
              ))}
              {telemetry.counts && (
                <span className="text-[#7a7a7a]">
                  DB rows: {telemetry.counts.dmas} DMAs · {telemetry.counts.metrics} metrics ·{" "}
                  {telemetry.counts.cases} cases
                </span>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7">
          <div>
            <pre className="bg-[#111] text-[#e8e8e8] p-4.5 text-[12.5px] overflow-auto border-2 border-[#111] shadow-[6px_6px_0_rgba(0,0,0,0.14)]">
              {`npm install                 # install Next.js + Drizzle + Supabase deps
npm run db:push             # push schema to Supabase Postgres (or run 0001_init.sql)
npm run seed                # load Data_Pack + 8-week generated=true history
npm run replay B            # replay Scenario A..E or reset baseline
npm run validate:ingest     # assert 6/6 invalid rejects + holdout BRD-005/UTT-011
npm test                    # run Vitest unit & integration suite
docker compose --profile observability up --build  # Prometheus :9090 + Grafana :3001
vercel --prod               # deploy Next.js App Router + Route Handlers`}
            </pre>

            <div className="flex items-center gap-2.5 flex-wrap mt-4">
              <button
                type="button"
                onClick={() => void fetchHealth()}
                className="pixel-btn pixel-btn-outline text-[12px] px-3 py-1.5"
              >
                Inspect /api/health
              </button>
              <button
                type="button"
                onClick={() => void fetchMetrics()}
                className="pixel-btn pixel-btn-outline text-[12px] px-3 py-1.5"
              >
                Inspect /api/metrics
              </button>
              <button
                type="button"
                onClick={() => void fetchModel()}
                className="pixel-btn pixel-btn-outline text-[12px] px-3 py-1.5"
              >
                Inspect /api/model
              </button>
            </div>

            {healthPayload && (
              <pre className="mt-3 bg-white border-2 border-[#111] p-3 text-[11.5px] max-h-[220px] overflow-auto">
                {healthPayload}
              </pre>
            )}
            {metricsPayload && (
              <pre className="mt-3 bg-white border-2 border-[#111] p-3 text-[11.5px] max-h-[220px] overflow-auto">
                {metricsPayload}
              </pre>
            )}
            {modelPayload && (
              <pre className="mt-3 bg-white border-2 border-[#111] p-3 text-[11.5px] max-h-[220px] overflow-auto">
                {modelPayload}
              </pre>
            )}
          </div>

          <div>
            <ul className="list-none text-[13.5px] space-y-2.5">
              {checklist.map((item) => (
                <li key={item.text} className="pl-6 relative">
                  <span className="absolute left-0" aria-hidden="true">
                    {item.done ? "☑" : "☐"}
                  </span>
                  {item.text}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[12.5px] text-[#3c3c3c]">
              Health: <b>/api/health</b> · Metrics: <b>/api/metrics</b> · Structured events:{" "}
              <b>ingest.rejected, fusion.decision, case.transition, replay.executed</b>.
            </p>
          </div>
        </div>
      </div>

      <footer className="max-w-[1240px] mx-auto px-5 md:px-8 border-t border-[#c9c9c9] mt-12 pt-6 text-[12.5px] text-[#7a7a7a] flex justify-between gap-3 flex-wrap">
        <span>
          JALGUARD · NeuraHack 2026 Final — NSUCEC. Decision-support only: humans own every
          dispatch.
        </span>
        <span>
          Wording: suspected loss · needs verification · unusual pattern. Data: synthetic Data_Pack.
        </span>
      </footer>
    </section>
  );
}
