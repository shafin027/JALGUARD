"use client";

import { useEffect, useRef, useState } from "react";
import type { ScenarioId } from "@/lib/types";

interface MascotCanvasProps {
  activeScenario: ScenarioId;
  modelDisabled: boolean;
}

const SCENARIO_MESSAGES: Record<ScenarioId, string[]> = {
  base: [
    "Suspected loss: DMA-GUL-014 night flow +18.1%. Verification crew suggested.",
    "CREW-N1 has 2 acoustic jobs tonight. Zero auto-dispatch.",
    "DMA-MDP-007 night flow +56% with PE-4402 pressure drop. Day survey queued.",
    "DMA-DHN-003 11-30 billing batch cleared; night flow steady at 12.4 kL/h.",
  ],
  a: [
    "Scenario A: DMA-JTR-002 apparent loss −150 kL/d with flat night flow.",
    "Billing artifact detected — confidence lowered to 0.15; meter audit suggested.",
    "Primary physical leak watch remains DMA-GUL-014 (+18.1% night flow).",
  ],
  b: [
    "Scenario B: 10 citizen reports in Dhanmondi (6 unique after dedup).",
    "SCADA stays flat at 12.4 kL/h — fusion emits review_required (0.41).",
    "3 reports without dma_id_hint resolved via Dhanmondi gazetteer.",
  ],
  c: [
    "Scenario C: Pressure feed stale 45 min on GUL-014. Rank frozen at 14:32Z.",
    "SNS-MDP-07B offline since 10:05Z — hydraulic role gap surfaced.",
    "SNS-DHN-03 live at 18:00Z — full nominal confidence (0.90) on DHN-003.",
  ],
  d: [
    "Scenario D: MDP-007 shows sustained leak (+62% NF) + concurrent heat surge.",
    "Dual causes retained simultaneously — metered & inflow stepped up together.",
    "No single-cause flip: separate evidence chips attached for operators.",
  ],
  e: [
    "Scenario E: WO-8831 closed (leak_repaired), owner crew_lead_night preserved.",
    "DMA-GUL-014 normalized to 18.9 kL/h — queue rank refreshed automatically.",
  ],
};

const TEARDROP_SPANS: Array<[number, number]> = [
  [11, 12],
  [10, 13],
  [9, 14],
  [8, 15],
  [7, 16],
  [6, 17],
  [5, 18],
  [4, 19],
  [4, 19],
  [3, 20],
  [3, 20],
  [2, 21],
  [2, 21],
  [2, 21],
  [2, 21],
  [2, 21],
  [2, 21],
  [2, 21],
  [2, 21],
  [2, 21],
  [3, 20],
  [3, 20],
  [3, 20],
  [4, 19],
  [4, 19],
  [5, 18],
  [6, 17],
];

export function MascotCanvas({ activeScenario, modelDisabled }: MascotCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [bubbleText, setBubbleText] = useState("");

  useEffect(() => {
    const msgs = modelDisabled
      ? [
          "RESILIENCE MODE: Intel kill-switch active. Deterministic SLA fallback ranker running; manual_review enforced.",
        ]
      : SCENARIO_MESSAGES[activeScenario];

    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setBubbleText(msgs[0] ?? "");
      return;
    }

    let cancelled = false;
    let msgIdx = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let typer: ReturnType<typeof setInterval> | null = null;

    const runMessage = () => {
      if (cancelled) return;
      const text = msgs[msgIdx % msgs.length] ?? "";
      msgIdx += 1;
      let charIdx = 0;
      setBubbleText("");
      typer = setInterval(() => {
        if (cancelled) return;
        charIdx += 1;
        setBubbleText(text.slice(0, charIdx));
        if (charIdx >= text.length) {
          if (typer) clearInterval(typer);
          timer = setTimeout(runMessage, 2600);
        }
      }, 26);
    };

    runMessage();
    return () => {
      cancelled = true;
      if (typer) clearInterval(typer);
      if (timer) clearTimeout(timer);
    };
  }, [activeScenario, modelDisabled]);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const W = 24;
    const H = 28;
    const S = 13;
    const off = document.createElement("canvas");
    off.width = W;
    off.height = H;
    const octx = off.getContext("2d");
    if (!octx) return;

    const snap = document.createElement("canvas");
    snap.width = cv.width;
    snap.height = cv.height;
    const sctx = snap.getContext("2d");

    ctx.imageSmoothingEnabled = false;
    const DARK = "#161616";
    const MID = "#a6a6a6";
    const LITE = "#cfcfcf";
    const BELLY = "#dedede";
    const WHITE = "#f4f4f4";

    const drawSprite = (blinkOn: boolean, waveOn: boolean) => {
      octx.clearRect(0, 0, W, H);
      for (let r = 0; r < TEARDROP_SPANS.length; r++) {
        const span = TEARDROP_SPANS[r];
        if (!span) continue;
        const [a, b] = span;
        for (let c = a; c <= b; c++) {
          const edge = c === a || c === b;
          const col = edge
            ? DARK
            : r <= 9
              ? LITE
              : r >= 21 && r <= 25 && c > 7 && c < 16
                ? BELLY
                : MID;
          octx.fillStyle = col;
          octx.fillRect(c, r, 1, 1);
        }
      }
      if (blinkOn) {
        octx.fillStyle = DARK;
        octx.fillRect(6, 12, 4, 1);
        octx.fillRect(14, 12, 4, 1);
      } else {
        octx.fillStyle = DARK;
        octx.fillRect(6, 10, 4, 5);
        octx.fillRect(14, 10, 4, 5);
        octx.fillStyle = WHITE;
        octx.fillRect(7, 11, 1, 2);
        octx.fillRect(15, 11, 1, 2);
      }
      octx.fillStyle = DARK;
      octx.fillRect(11, 16, 2, 1);
      octx.fillRect(10, 17, 1, 1);
      octx.fillRect(13, 17, 1, 1);
      octx.fillStyle = "#e2e2e2";
      octx.fillRect(4, 15, 2, 1);
      octx.fillRect(18, 15, 2, 1);
      octx.fillStyle = DARK;
      octx.fillRect(0, 16, 2, 3);
      if (waveOn) {
        octx.fillRect(22, 10, 2, 7);
      } else {
        octx.fillRect(22, 16, 2, 3);
      }
      octx.fillRect(6, 27, 3, 1);
      octx.fillRect(15, 27, 3, 1);
    };

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let nextBlink = t0 + 3200;
    let blinkUntil = 0;
    let nextWave = t0 + 6000;
    let waveUntil = 0;
    let rafId = 0;

    const frame = (now: number) => {
      if (now > nextBlink) {
        blinkUntil = now + 150;
        nextBlink = now + 2600 + Math.random() * 2200;
      }
      if (now > nextWave) {
        waveUntil = now + 1300;
        nextWave = now + 5200 + Math.random() * 3000;
      }
      const blink = now < blinkUntil;
      const wave = now < waveUntil;
      drawSprite(blink, wave);

      const bob = reduce ? 0 : Math.round(Math.sin(now / 420) * 4);
      ctx.clearRect(0, 0, cv.width, cv.height);

      ctx.fillStyle = "rgba(0,0,0,.14)";
      ctx.beginPath();
      ctx.ellipse(cv.width / 2, cv.height - 14, 96 + bob * 2, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.drawImage(off, 0, 0, W, H, 0, 14 + bob, W * S, H * S);

      ctx.fillStyle = "rgba(0,0,0,.22)";
      for (let i = 0; i < 5; i++) {
        const y = 60 + Math.random() * 260;
        const len = 40 + Math.random() * 150;
        const x0 = Math.max(
          8,
          Math.random() < 0.5
            ? cv.width / 2 - 150 - Math.random() * 60
            : cv.width / 2 + 120 + Math.random() * 40,
        );
        ctx.fillRect(x0, y, len, 1.5);
      }

      if (!reduce && sctx) {
        sctx.clearRect(0, 0, snap.width, snap.height);
        sctx.drawImage(cv, 0, 0);
        const bands = 2 + Math.floor(Math.random() * 3);
        for (let i = 0; i < bands; i++) {
          const y = 40 + Math.random() * 300;
          const h = 5 + Math.random() * 16;
          const dx = (Math.random() * 26 - 13) | 0;
          ctx.drawImage(snap, 0, y, cv.width, h, dx, y, cv.width, h);
        }
      }

      ctx.fillStyle = "rgba(0,0,0,.10)";
      for (let y = 0; y < cv.height; y += 4) {
        ctx.fillRect(0, y, cv.width, 1);
      }

      if (!reduce) {
        rafId = requestAnimationFrame(frame);
      }
    };

    drawSprite(false, false);
    if (reduce) {
      frame(performance.now());
    } else {
      rafId = requestAnimationFrame(frame);
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="relative h-[440px] lg:h-[540px]">
      <div
        className="absolute top-4 right-0 z-10 max-w-[340px] min-w-[250px] bg-white border-2 border-[#111] px-4 py-3.5 text-[14px] leading-relaxed shadow-[5px_5px_0_rgba(0,0,0,0.16)]"
        aria-live="polite"
      >
        <span>{bubbleText}</span>
        <span className="typing-cursor" />
        <span
          aria-hidden="true"
          className="absolute left-[26px] -bottom-[12px] w-0 h-0 border-[8px] border-transparent border-t-[12px] border-t-[#111] border-b-0"
        />
      </div>
      <canvas
        ref={canvasRef}
        width={336}
        height={392}
        aria-label="JalGuard Pixel Water-Drop Sentinel Mascot"
        className="absolute left-1/2 bottom-6 -translate-x-1/2 w-[min(410px,80%)]"
        style={{ imageRendering: "pixelated" }}
      />
      <div className="scanlines-overlay pointer-events-none absolute inset-0" />
    </div>
  );
}
