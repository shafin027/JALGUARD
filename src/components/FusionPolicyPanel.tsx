"use client";

import { formatDualTimestamp } from "@/lib/time";
import type { FusionLogEntry } from "@/lib/types";

interface FusionPolicyPanelProps {
  fusionLog: FusionLogEntry[];
}

export function FusionPolicyPanel({ fusionLog }: FusionPolicyPanelProps) {
  return (
    <section id="fusion" className="border-t border-[#c9c9c9] py-14">
      <div className="max-w-[1240px] mx-auto px-5 md:px-8">
        <div className="flex items-baseline gap-4 flex-wrap mb-2">
          <h2 className="font-pixel text-[26px] uppercase tracking-[0.02em]">Fusion Policy</h2>
          <span className="text-[12px] text-[#7a7a7a]">
            agreement ↑ · conflict → verification-first
          </span>
        </div>
        <p className="text-[#3c3c3c] mb-7 max-w-[74ch]">
          Four intelligence roles feed one dedicated policy layer. When signals agree, confidence
          rises. When they conflict — a report burst with flat SCADA, or a stale/offline sensor —
          fusion lowers confidence, surfaces the role gap, and emits <b>review_required</b>.
        </p>

        <div className="flex items-stretch gap-3.5 flex-wrap mb-7">
          <div className="grid gap-2.5 flex-1 min-w-[260px]">
            <div className="border-2 border-[#111] bg-white px-3.5 py-2.5 text-[13px] shadow-[3px_3px_0_rgba(0,0,0,0.14)]">
              <b className="block text-[13.5px]">R1 · Temporal / NRW Sentinel</b>
              <span className="text-[#7a7a7a] text-[11.5px]">
                MAD robust z + CUSUM + billing artifact vs physical loss + multi-cause
              </span>
            </div>
            <div className="border-2 border-[#111] bg-white px-3.5 py-2.5 text-[13px] shadow-[3px_3px_0_rgba(0,0,0,0.14)]">
              <b className="block text-[13.5px]">R2 · Hydraulic / Stress Analyst</b>
              <span className="text-[#7a7a7a] text-[11.5px]">
                pressure events, sensor feed_status, missing inflow, WO age vs SLA
              </span>
            </div>
            <div className="border-2 border-[#111] bg-white px-3.5 py-2.5 text-[13px] shadow-[3px_3px_0_rgba(0,0,0,0.14)]">
              <b className="block text-[13.5px]">R3 · Citizen Signal NLP</b>
              <span className="text-[#7a7a7a] text-[11.5px]">
                BN/EN/Banglish · bilingual dedup · gazetteer→DMA · ambiguity review
              </span>
            </div>
            <div className="border-2 border-[#111] bg-white px-3.5 py-2.5 text-[13px] shadow-[3px_3px_0_rgba(0,0,0,0.14)]">
              <b className="block text-[13.5px]">R4 · Impact &amp; Constraint Ranker</b>
              <span className="text-[#7a7a7a] text-[11.5px]">
                multi-criteria: evidence × critical sites × SLA ÷ shift crew limits
              </span>
            </div>
          </div>

          <div className="self-center text-[22px] font-bold hidden md:block">▶</div>

          <div className="border-[3px] border-double border-[#111] bg-[#111] text-[#f2f2f2] px-5 py-5 self-center font-pixel text-[15px] text-center leading-relaxed">
            FUSION
            <small className="block font-mono-body text-[11.5px] text-[#cfcfcf] mt-1.5">
              confidence ∈ [0,1] · or review_required
              <br />
              per-DMA degraded mode &amp; role gap
            </small>
          </div>

          <div className="self-center text-[22px] font-bold hidden md:block">▶</div>

          <div className="border-2 border-[#111] bg-white px-4 py-3.5 self-center text-[13px] shadow-[3px_3px_0_rgba(0,0,0,0.14)] max-w-[260px]">
            <b className="block text-[13.5px]">Ranked Queue + Cases</b>
            <span className="text-[#7a7a7a] text-[11.5px]">
              Supabase persisted · immutable audit trail · fallback ranker on model kill
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse bg-[#f7f7f7] border-2 border-[#111] text-[13px]">
            <thead>
              <tr className="bg-[#e9e9e9] border-b-2 border-[#111] text-left text-[11.5px] uppercase tracking-[0.07em]">
                <th className="p-2.5">Timestamp (UTC / BDT)</th>
                <th className="p-2.5">DMA</th>
                <th className="p-2.5">Situation</th>
                <th className="p-2.5">Fusion decision</th>
                <th className="p-2.5">Emitted</th>
              </tr>
            </thead>
            <tbody>
              {fusionLog.map((entry, idx) => (
                <tr key={`${entry.dmaId}-${idx}`} className="border-b border-[#c9c9c9]">
                  <td className="p-2.5 whitespace-nowrap text-[12px]">
                    {formatDualTimestamp(entry.ts)}
                  </td>
                  <td className="p-2.5 font-bold whitespace-nowrap">{entry.dmaId}</td>
                  <td className="p-2.5">{entry.situation}</td>
                  <td className="p-2.5 text-[#3c3c3c]">{entry.decision}</td>
                  <td className="p-2.5 whitespace-nowrap">
                    <div className="flex flex-wrap gap-1.5">
                      {entry.emittedBadges.map((b) => (
                        <span
                          key={b}
                          className={`inline-block border-2 border-[#111] px-2 py-0.5 text-[11px] font-bold ${
                            b === "review_required"
                              ? "bg-white border-dashed"
                              : b === "STALE" || b === "ROLE_GAP"
                                ? "stale-badge"
                                : b === "FALLBACK"
                                  ? "bg-[#111] text-white"
                                  : "bg-[#e6e6e6]"
                          }`}
                        >
                          {b}
                        </span>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
