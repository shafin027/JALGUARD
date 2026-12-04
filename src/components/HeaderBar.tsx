"use client";

import type { OperatorRole } from "@/lib/types";
import type { BackendMode } from "@/server/store/repository";

interface HeaderBarProps {
  ingestStatus: "ok" | "degraded" | "down";
  dmaCount: number;
  backendMode: BackendMode;
  operatorRole: OperatorRole;
  onChangeRole: (role: OperatorRole) => void;
}

const ROLE_LABELS: Record<OperatorRole, string> = {
  coordinator: "Coordinator",
  crew: "Crew Lead",
  analyst: "NRW Analyst",
};

export function HeaderBar({
  ingestStatus,
  dmaCount,
  backendMode,
  operatorRole,
  onChangeRole,
}: HeaderBarProps) {
  const backendBadge =
    backendMode === "postgres"
      ? "SUPABASE PG"
      : backendMode === "supabase-rest"
        ? "SUPABASE REST"
        : "DEGRADED MEMORY";

  return (
    <header className="sticky top-0 z-50 bg-[#efefef]/95 backdrop-blur-xs border-b border-[#c9c9c9]">
      <div className="max-w-[1240px] mx-auto px-5 md:px-8 flex items-center justify-between py-3.5 gap-3 flex-wrap">
        <a
          className="flex items-center gap-2.5 no-underline"
          href="#top"
          aria-label="JalGuard home"
        >
          <svg
            width="26"
            height="26"
            viewBox="0 0 13 13"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <g fill="#111">
              <rect x="6" y="0" width="1" height="1" />
              <rect x="5" y="1" width="3" height="1" />
              <rect x="4" y="2" width="5" height="1" />
              <rect x="3" y="3" width="7" height="1" />
              <rect x="2" y="4" width="9" height="1" />
              <rect x="1" y="5" width="11" height="7" />
              <rect x="2" y="12" width="9" height="1" />
            </g>
            <g fill="#efefef">
              <rect x="4" y="6" width="2" height="3" />
              <rect x="8" y="6" width="2" height="3" />
            </g>
            <g fill="#111">
              <rect x="4" y="7" width="2" height="1" />
              <rect x="8" y="7" width="2" height="1" />
            </g>
          </svg>
          <span className="font-pixel text-[13px] tracking-wider uppercase hidden sm:inline">
            JALGUARD
          </span>
        </a>

        <nav aria-label="Sections" className="hidden lg:flex items-center gap-7 text-[14px]">
          <a
            href="#queue"
            className="no-underline pb-0.5 border-b-2 border-transparent hover:border-[#111]"
          >
            Queue
          </a>
          <a
            href="#case"
            className="no-underline pb-0.5 border-b-2 border-transparent hover:border-[#111]"
          >
            Case
          </a>
          <a
            href="#fusion"
            className="no-underline pb-0.5 border-b-2 border-transparent hover:border-[#111]"
          >
            Fusion
          </a>
          <a
            href="#signals"
            className="no-underline pb-0.5 border-b-2 border-transparent hover:border-[#111]"
          >
            Signals
          </a>
          <a
            href="#quarantine"
            className="no-underline pb-0.5 border-b-2 border-transparent hover:border-[#111]"
          >
            Quarantine
          </a>
          <a
            href="#accuracy"
            className="no-underline pb-0.5 border-b-2 border-transparent hover:border-[#111]"
          >
            Accuracy
          </a>
          <a
            href="#docs"
            className="no-underline pb-0.5 border-b-2 border-transparent hover:border-[#111]"
          >
            Runbook
          </a>
        </nav>

        <div className="flex items-center gap-2 flex-wrap">
          <label className="text-[11px] text-[#7a7a7a] flex items-center gap-1.5 border border-[#c9c9c9] bg-white px-2 py-1">
            <span>ROLE</span>
            <select
              aria-label="Operator Role"
              value={operatorRole}
              onChange={(e) => onChangeRole(e.target.value as OperatorRole)}
              className="bg-transparent text-[#111] font-bold text-[12px] outline-none cursor-pointer"
            >
              {(Object.keys(ROLE_LABELS) as OperatorRole[]).map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABELS[role]}
                </option>
              ))}
            </select>
          </label>
          <span className="text-[12px] text-[#7a7a7a] border border-[#c9c9c9] bg-[#f7f7f7] px-2 py-1">
            INGEST{" "}
            <b className="text-[#111]">
              {ingestStatus === "ok" ? "LIVE" : ingestStatus.toUpperCase()}
            </b>{" "}
            · {dmaCount} DMAs
          </span>
          <span
            className={`text-[11px] font-bold border px-2 py-1 ${
              backendMode === "degraded-memory"
                ? "border-[#111] hatch-bg text-[#111]"
                : "border-[#111] bg-[#111] text-[#f5f5f5]"
            }`}
          >
            {backendBadge}
          </span>
        </div>
      </div>
    </header>
  );
}
