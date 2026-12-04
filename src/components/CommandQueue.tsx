"use client";

import { Fragment, useState } from "react";
import { formatDualTimestamp } from "@/lib/time";
import type { QueueSnapshotRow, ScenarioId } from "@/lib/types";

interface CommandQueueProps {
  queue: QueueSnapshotRow[];
  activeScenario: ScenarioId;
  globalIngestStatus: "ok" | "degraded" | "down";
  modelDisabled: boolean;
  simulateDbOutage: boolean;
  degradedReason: string | null;
  busy: boolean;
  onReplay: (scenario: ScenarioId | "reset") => Promise<void>;
  onToggleModelKill: (nextDisabled: boolean) => Promise<void>;
  onToggleDbOutage: (nextOutage: boolean) => Promise<void>;
  onSelectDmaCase: (dmaId: string) => void;
}

const SCENARIO_BUTTONS: Array<{ id: ScenarioId; label: string }> = [
  { id: "base", label: "Baseline" },
  { id: "a", label: "Scenario A — Billing Spike" },
  { id: "b", label: "Scenario B — Report Flood" },
  { id: "c", label: "Scenario C — Stale Pressure" },
  { id: "d", label: "Scenario D — Combined Stress" },
  { id: "e", label: "Scenario E — Case Closure" },
];

function renderFactorCells(val: number): string {
  const clamped = Math.max(0, Math.min(5, val));
  return "■".repeat(clamped) + "□".repeat(5 - clamped);
}

function getBadgeStyle(row: QueueSnapshotRow): { className: string; label: string } {
  if (row.fallbackMode) {
    return {
      className: "bg-white border-2 border-dashed border-[#111]",
      label: "FALLBACK · review",
    };
  }
  if (row.feedStatus === "stale") {
    return { className: "stale-badge", label: `${row.confidenceTier}↓ · STALE` };
  }
  if (row.reviewRequired) {
    return { className: "bg-white border-2 border-dashed border-[#111]", label: "review_required" };
  }
  if (row.patterns.includes("billing_artifact")) {
    return { className: "bg-[#e6e6e6] border-2 border-[#111]", label: "LOW · artifact" };
  }
  if (row.confidenceTier === "HIGH") {
    return {
      className: "bg-[#111] text-[#f5f5f5] border-2 border-[#111]",
      label: "HIGH · nominal",
    };
  }
  if (row.confidenceTier === "MED") {
    return { className: "bg-[#bbb] text-[#111] border-2 border-[#111]", label: "MED · verify" };
  }
  return { className: "bg-[#e6e6e6] text-[#111] border-2 border-[#111]", label: "LOW · watch" };
}

export function CommandQueue({
  queue,
  activeScenario,
  globalIngestStatus,
  modelDisabled,
  simulateDbOutage,
  degradedReason,
  busy,
  onReplay,
  onToggleModelKill,
  onToggleDbOutage,
  onSelectDmaCase,
}: CommandQueueProps) {
  const [expandedDma, setExpandedDma] = useState<string | null>("DMA-GUL-014");
  const [showAllBaseline, setShowAllBaseline] = useState(false);

  const visibleRows = showAllBaseline
    ? queue
    : queue.filter(
        (r) =>
          r.rank !== null ||
          r.patterns.includes("billing_artifact") ||
          r.dmaId === "DMA-DHN-003" ||
          r.dmaId === "DMA-JTR-002",
      );

  return (
    <section id="queue" className="border-t border-[#c9c9c9] py-14">
      <div className="max-w-[1240px] mx-auto px-5 md:px-8">
        <div className="flex items-baseline gap-4 flex-wrap mb-2">
          <h2 className="font-pixel text-[26px] uppercase tracking-[0.02em]">Command Queue</h2>
          <span className="text-[12px] text-[#7a7a7a]">
            ranked · 4-role factors visible · evidence-bound
          </span>
        </div>
        <p className="text-[#3c3c3c] mb-6 max-w-[76ch]">
          Every row exposes explicit factors (EV evidence · IM impact · SLA urgency · CR crew
          capacity), fused confidence, and honest caveats on stale or conflicting signals. Replay
          scenarios A–E live or engage the model kill-switch to verify deterministic fallback.
        </p>

        <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
          <div
            className="inline-flex flex-wrap border-2 border-[#111] bg-white"
            role="group"
            aria-label="Scenario replay"
          >
            {SCENARIO_BUTTONS.map((btn) => {
              const active = activeScenario === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void onReplay(btn.id)}
                  className={`font-bold text-[12.5px] px-3.5 py-2 border-r border-b md:border-b-0 border-[#111] last:border-r-0 cursor-pointer transition-colors ${
                    active
                      ? "bg-[#111] text-[#f5f5f5]"
                      : "bg-transparent text-[#111] hover:bg-[#efefef]"
                  }`}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              disabled={busy}
              onClick={() => void onReplay("reset")}
              className="pixel-btn pixel-btn-outline text-[12px] px-3 py-2"
            >
              Reset Baseline
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onToggleModelKill(!modelDisabled)}
              className={`pixel-btn text-[12px] px-3 py-2 ${
                modelDisabled ? "bg-[#111] text-[#f5f5f5]" : "pixel-btn-outline"
              }`}
            >
              {modelDisabled ? "Restore Intel Models" : "Kill Intel Model (Fallback)"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onToggleDbOutage(!simulateDbOutage)}
              className={`pixel-btn text-[12px] px-3 py-2 ${
                simulateDbOutage ? "bg-[#111] text-[#f5f5f5]" : "pixel-btn-outline"
              }`}
            >
              {simulateDbOutage ? "Restore Supabase DB" : "Simulate DB Outage"}
            </button>
          </div>
        </div>

        {globalIngestStatus !== "ok" && (
          <div className="degraded-banner px-3.5 py-2.5 font-bold text-[13px] mb-4">
            ⚠ GLOBAL INGEST: {globalIngestStatus.toUpperCase()} — GUL-014 stale (14:32Z) · MDP-007
            offline (10:05Z) · DHN-003 live (18:00Z)
          </div>
        )}

        {modelDisabled && (
          <div className="degraded-banner px-3.5 py-2.5 font-bold text-[13px] mb-4">
            ⚠ RESILIENCE FALLBACK ACTIVE — R1/R3 models disabled; deterministic WO SLA + critical
            site fallback ranker serving with manual_review enforced.
          </div>
        )}

        {degradedReason && (
          <div className="border border-[#111] bg-[#f7f7f7] px-3.5 py-2 text-[12px] text-[#3c3c3c] mb-4">
            <b>Persistence notice:</b> {degradedReason}
          </div>
        )}

        <div className="overflow-x-auto">
          <table
            className="w-full border-collapse bg-[#f7f7f7] border-2 border-[#111]"
            aria-live="polite"
          >
            <thead>
              <tr className="bg-[#e9e9e9] border-b-2 border-[#111] text-[12px] uppercase tracking-[0.08em] text-[#3c3c3c] text-left">
                <th className="p-2.5 w-[44px]">#</th>
                <th className="p-2.5 w-[130px]">DMA</th>
                <th className="p-2.5 w-[220px]">Pattern</th>
                <th className="p-2.5">Evidence</th>
                <th className="p-2.5 w-[190px]">Factors</th>
                <th className="p-2.5 w-[135px]">Crew</th>
                <th className="p-2.5 w-[205px]">Confidence</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const badge = getBadgeStyle(row);
                const isExpanded = expandedDma === row.dmaId;
                return (
                  <Fragment key={row.dmaId}>
                    <tr
                      onClick={() => setExpandedDma(isExpanded ? null : row.dmaId)}
                      className="border-b border-[#c9c9c9] hover:bg-[#e6e6e6] cursor-pointer align-top text-[13.5px]"
                    >
                      <td className="p-3 font-pixel text-[18px]">{row.rank ?? "–"}</td>
                      <td className="p-3 font-bold whitespace-nowrap">
                        <div>{row.dmaId}</div>
                        <div className="text-[11px] font-normal text-[#7a7a7a]">{row.dmaName}</div>
                      </td>
                      <td className="p-3">
                        <div className="font-bold">{row.patternLabel}</div>
                        {row.patterns.length > 1 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {row.patterns.map((p) => (
                              <span
                                key={p}
                                className="text-[10.5px] border border-[#111] bg-[#111] text-[#f5f5f5] px-1.5 py-0.5"
                              >
                                {p}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1.5 max-w-[420px]">
                          {row.evidence.map((ev) => (
                            <span
                              key={ev}
                              className="border border-[#111] bg-white px-2 py-0.5 text-[12px] whitespace-nowrap"
                            >
                              {ev}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="flex gap-3">
                          {(
                            [
                              ["EV", row.factors.ev],
                              ["IM", row.factors.im],
                              ["SLA", row.factors.sla],
                              ["CR", row.factors.cr],
                            ] as const
                          ).map(([label, val]) => (
                            <div key={label} className="text-center">
                              <div className="text-[11.5px] tracking-[1px] whitespace-nowrap">
                                {renderFactorCells(val)}
                              </div>
                              <div className="text-[10px] text-[#7a7a7a] tracking-[0.06em]">
                                {label}
                              </div>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="p-3 text-[12.5px]">{row.crewSummary}</td>
                      <td className="p-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`inline-block px-2 py-0.5 text-[11px] font-bold tracking-[0.04em] ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          <span className="text-[11.5px] text-[#7a7a7a]">
                            conf {row.confidence.toFixed(2)}
                          </span>
                        </div>
                        {row.caveat && (
                          <span className="block mt-1.5 text-[12px] text-[#444] italic">
                            {row.caveat}
                          </span>
                        )}
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-[#efefef] border-b border-[#111]">
                        <td colSpan={7} className="p-3.5">
                          <div className="flex items-center justify-between gap-4 flex-wrap mb-2.5">
                            <div className="text-[12px]">
                              <b>4-Role Contribution Trace ({row.dmaId})</b> · Score:{" "}
                              <b>{row.score.toFixed(3)}</b> · Policy: <b>{row.policyVersion}</b>
                              {row.frozenAt && (
                                <>
                                  {" "}
                                  · Frozen at: <b>{formatDualTimestamp(row.frozenAt)}</b>
                                </>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectDmaCase(row.dmaId);
                              }}
                              className="pixel-btn pixel-btn-outline text-[11.5px] px-2.5 py-1"
                            >
                              Inspect Case &amp; Bangla Alert ▸
                            </button>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
                            {row.roleContributions.map((rc) => (
                              <div
                                key={rc.roleId}
                                className="border border-[#111] bg-white p-2.5 text-[12px]"
                              >
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <b>
                                    {rc.roleId} · {rc.roleName}
                                  </b>
                                  <span className="border border-[#111] px-1 text-[10px] uppercase">
                                    {rc.status} · {rc.score.toFixed(2)}
                                  </span>
                                </div>
                                <p className="text-[#3c3c3c] text-[11.5px]">{rc.summary}</p>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-3 flex items-center justify-between text-[12px] text-[#7a7a7a] flex-wrap gap-2">
          <span>Click any row to inspect the 5-role trace (R1–R5).</span>
          <button
            type="button"
            onClick={() => setShowAllBaseline((prev) => !prev)}
            className="underline cursor-pointer bg-transparent border-0 text-[#111] font-bold"
          >
            {showAllBaseline ? "Hide nominal single-day DMAs" : `Show all ${queue.length} DMAs`}
          </button>
        </div>
      </div>
    </section>
  );
}
