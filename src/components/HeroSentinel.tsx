"use client";

import type { ScenarioId } from "@/lib/types";
import { MascotCanvas } from "./MascotCanvas";

interface HeroSentinelProps {
  dmaCount: number;
  rejectsCount: number;
  generatedMetricsCount: number;
  activeScenario: ScenarioId;
  modelDisabled: boolean;
}

export function HeroSentinel({
  dmaCount,
  rejectsCount,
  generatedMetricsCount,
  activeScenario,
  modelDisabled,
}: HeroSentinelProps) {
  return (
    <section className="relative pt-12 pb-10 min-h-[600px] border-t-0">
      <div className="max-w-[1240px] mx-auto px-5 md:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-[1.18fr_0.82fr] gap-6 items-center">
          <div>
            <h1 className="font-pixel font-bold uppercase text-[clamp(36px,5.3vw,72px)] leading-[1.02] tracking-[0.01em] text-[#141414]">
              JALGUARD
              <span className="block">NRW COMMAND</span>
            </h1>
            <p className="mt-6 mb-7 max-w-[46ch] text-[#3c3c3c] text-[16px]">
              JalGuard watches DMA flows, pressure feeds and citizen reports — flags{" "}
              <b>suspected loss</b>, ranks what to verify first under crew limits, and stays honest
              when data goes stale.
            </p>
            <div className="flex items-center gap-6 flex-wrap">
              <a className="pixel-btn text-[15px] px-[22px] py-[13px] no-underline" href="#queue">
                Open Command Queue
              </a>
              <a
                className="font-bold text-[15px] py-3 px-1.5 border-b-2 border-transparent hover:border-[#111] no-underline"
                href="#fusion"
              >
                Watch Fusion Decide ▸
              </a>
            </div>
            <div className="mt-10 text-[12.5px] text-[#3c3c3c] flex items-center gap-2 flex-wrap">
              <span>{dmaCount} DMAs watched</span>
              <span aria-hidden="true">▪</span>
              <span>4 roles fused</span>
              <span aria-hidden="true">▪</span>
              <span>{rejectsCount} invalid quarantined</span>
              <span aria-hidden="true">▪</span>
              <span>{generatedMetricsCount} extended history rows</span>
              <span aria-hidden="true">▪</span>
              <span>0 auto-dispatch</span>
            </div>
          </div>
          <MascotCanvas activeScenario={activeScenario} modelDisabled={modelDisabled} />
        </div>
      </div>
    </section>
  );
}
