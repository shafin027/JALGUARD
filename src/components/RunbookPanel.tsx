"use client";

import { useState } from "react";
import type { BackendMode } from "@/server/store/repository";

interface RunbookPanelProps {
  backendMode: BackendMode;
  policyVersion: string;
}

export function RunbookPanel({ backendMode, policyVersion }: RunbookPanelProps) {
  const [healthPayload, setHealthPayload] = useState<string | null>(null);
  const [metricsPayload, setMetricsPayload] = useState<string | null>(null);

  const fetchHealth = async () => {
    const res = await fetch("/api/health", { cache: "no-store" });
    setHealthPayload(JSON.stringify(await res.json(), null, 2));
    setMetricsPayload(null);
  };

  const fetchMetrics = async () => {
    const res = await fetch("/api/metrics", { cache: "no-store" });
    setMetricsPayload(await res.text());
    setHealthPayload(null);
  };

  const checklist = [
    { done: true, text: "Working end-to-end Next.js 15 + Supabase + Vercel application" },
    { done: true, text: "Setup & deployment docs (README, SETUP, ARCHITECTURE, DATA_NOTE)" },
    { done: true, text: "4 named intelligence roles + dedicated fusion policy + fallback ranker" },
    { done: true, text: "Ingest validation (6/6 invalid_ingest rejected) + holdout self-test" },
    { done: true, text: "Operator UI: ranked queue, GeoJSON/centroid map, cases, Bangla alert" },
    { done: true, text: "Observability: pino JSON logs + /api/health + /api/metrics (Prometheus)" },
    { done: true, text: "Resilience: kill-switch fallback ranker + DB degraded-memory fallback" },
    { done: true, text: "Load-test script (tests/load/queue.js) + k6 execution guide" },
  ];

  return (
    <section id="docs" className="border-t border-[#c9c9c9] py-14">
      <div className="max-w-[1240px] mx-auto px-5 md:px-8">
        <div className="flex items-baseline gap-4 flex-wrap mb-4">
          <h2 className="font-pixel text-[26px] uppercase tracking-[0.02em]">
            Runbook &amp; Observability
          </h2>
          <span className="text-[12px] text-[#7a7a7a]">
            vercel · supabase · policy {policyVersion} · backend {backendMode}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-7">
          <div>
            <pre className="bg-[#111] text-[#e8e8e8] p-4.5 text-[12.5px] overflow-auto border-2 border-[#111] shadow-[6px_6px_0_rgba(0,0,0,0.14)]">
              {`npm install                 # install Next.js + Drizzle + Supabase deps
npm run db:push             # push schema to Supabase Postgres (or run 0001_init.sql)
npm run seed                # load Data_Pack + 8-week generated=true history
npm run replay B            # replay Scenario A..E or reset baseline
npm run validate:ingest     # assert 6/6 invalid rejects + holdout BRD-005/UTT-011
npm test                    # run Vitest unit & integration suite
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
