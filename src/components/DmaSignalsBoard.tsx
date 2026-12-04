"use client";

import { useState } from "react";
import "leaflet/dist/leaflet.css";
import { formatUtcShort } from "@/lib/time";
import { OsmMap } from "./OsmMap";
import type {
  CitizenReport,
  CriticalSite,
  DmaBoundaryFeature,
  DmaMaster,
  InferenceMetricInput,
  IngestReject,
  QueueSnapshotRow,
} from "@/lib/types";

interface DmaSignalsBoardProps {
  dmas: DmaMaster[];
  queue: QueueSnapshotRow[];
  criticalSites: CriticalSite[];
  boundaries: DmaBoundaryFeature[];
  reports: CitizenReport[];
  ingestRejects: IngestReject[];
  busy: boolean;
  onRunInvalidIngest: () => Promise<void>;
}

interface HoldoutResponse {
  allPassed: boolean;
  results: Array<{
    dmaId: string;
    nightFlowKlH: number;
    baselineNightFlow: number;
    upliftPct: number;
    inflowMissing: boolean;
    flaggedSuspectedLoss: boolean;
    confidence: number;
    expectedTag: string | null;
    passed: boolean;
  }>;
}

interface DmaDetailResponse {
  ok: boolean;
  dma: DmaMaster;
  recentMetrics: InferenceMetricInput[];
}

function projectCoord(lat: number, lon: number): [number, number] {
  const minLon = 90.345;
  const maxLon = 90.455;
  const minLat = 23.7;
  const maxLat = 23.89;
  const x = ((lon - minLon) / (maxLon - minLon)) * 460 + 20;
  const y = 300 - ((lat - minLat) / (maxLat - minLat)) * 270;
  return [Number(x.toFixed(1)), Number(y.toFixed(1))];
}

export function DmaSignalsBoard({
  dmas,
  queue,
  criticalSites,
  boundaries,
  reports,
  ingestRejects,
  busy,
  onRunInvalidIngest,
}: DmaSignalsBoardProps) {
  const [holdoutReport, setHoldoutReport] = useState<HoldoutResponse | null>(null);
  const [runningHoldout, setRunningHoldout] = useState(false);
  const [selectedDmaDetail, setSelectedDmaDetail] = useState<DmaDetailResponse | null>(null);
  const [loadingDma, setLoadingDma] = useState<string | null>(null);
  const [mapMode, setMapMode] = useState<"topology" | "osm">("topology");

  const inspectDma = async (dmaId: string) => {
    if (selectedDmaDetail?.dma.dmaId === dmaId) {
      setSelectedDmaDetail(null);
      return;
    }
    setLoadingDma(dmaId);
    try {
      const res = await fetch(`/api/dmas/${encodeURIComponent(dmaId)}`, { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as DmaDetailResponse;
        setSelectedDmaDetail(data);
      }
    } finally {
      setLoadingDma(null);
    }
  };

  const runHoldout = async () => {
    setRunningHoldout(true);
    try {
      const res = await fetch("/api/holdout", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as HoldoutResponse;
        setHoldoutReport(data);
      }
    } finally {
      setRunningHoldout(false);
    }
  };

  return (
    <section id="signals" className="border-t border-[#c9c9c9] py-14">
      <div className="max-w-[1240px] mx-auto px-5 md:px-8">
        <div className="flex items-baseline gap-4 flex-wrap mb-2">
          <h2 className="font-pixel text-[26px] uppercase tracking-[0.02em]">
            Signals &amp; DMA Board
          </h2>
          <span className="text-[12px] text-[#7a7a7a]">
            grayscale status encoding — click any DMA to inspect obs_ts vs applied_ts
          </span>
        </div>
        <p className="text-[#3c3c3c] mb-6 max-w-[74ch]">
          Solid ink = active suspected loss · diagonal hatch = degraded feed or billing artifact ·
          stipple dots = within baseline. Polygons exist for 2 of 8 DMAs (`DMA-GUL-014` &amp;
          `DMA-MDP-007`); the remaining 6 render on centroids (documented Data_Pack limitation).
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-[1.35fr_0.95fr] gap-6 mb-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {dmas.map((dma) => {
              const q = queue.find((item) => item.dmaId === dma.dmaId);
              const isLeak = q?.patterns.includes("physical_loss_uplift");
              const isDegradedOrArtifact =
                q?.feedStatus === "stale" ||
                q?.feedStatus === "offline" ||
                q?.patterns.includes("billing_artifact") ||
                q?.patterns.includes("report_burst_conflict");

              const cardStyle =
                isLeak && !isDegradedOrArtifact
                  ? "bg-[#111] text-[#f2f2f2]"
                  : isDegradedOrArtifact
                    ? "hatch-bg text-[#111]"
                    : "dots-bg text-[#111]";

              const mutedClass =
                isLeak && !isDegradedOrArtifact ? "text-[#bdbdbd]" : "text-[#7a7a7a]";

              return (
                <button
                  key={dma.dmaId}
                  type="button"
                  onClick={() => void inspectDma(dma.dmaId)}
                  className={`text-left border-2 border-[#111] p-3.5 cursor-pointer transition-transform hover:-translate-y-0.5 ${cardStyle}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[13.5px]">{dma.dmaId}</span>
                    <span className={`text-[11px] ${mutedClass}`}>
                      {loadingDma === dma.dmaId ? "..." : (q?.feedStatus.toUpperCase() ?? "LIVE")}
                    </span>
                  </div>
                  <div className={`text-[12px] mb-2 ${mutedClass}`}>
                    {dma.name} · pop {dma.populationEst.toLocaleString()}
                  </div>
                  <div
                    className={`text-[12px] border-t border-dashed pt-2 ${
                      isLeak && !isDegradedOrArtifact ? "border-[#555]" : "border-[#c9c9c9]"
                    }`}
                  >
                    {q ? `${q.patternLabel} (conf ${q.confidence.toFixed(2)})` : "within baseline"}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pixel-card p-4">
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <b className="font-pixel text-[13px] uppercase">
                {mapMode === "topology"
                  ? "Ward Topology (GeoJSON + Centroids)"
                  : "Live Map (OpenStreetMap)"}
              </b>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-[#7a7a7a]">2/8 polygons · 5 sites</span>
                <div className="inline-flex border border-[#111] text-[10.5px] font-bold">
                  <button
                    type="button"
                    onClick={() => setMapMode("topology")}
                    aria-pressed={mapMode === "topology"}
                    className={`px-2 py-1 cursor-pointer border-r border-[#111] ${
                      mapMode === "topology" ? "bg-[#111] text-white" : "bg-transparent"
                    }`}
                  >
                    TOPOLOGY
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapMode("osm")}
                    aria-pressed={mapMode === "osm"}
                    className={`px-2 py-1 cursor-pointer ${
                      mapMode === "osm" ? "bg-[#111] text-white" : "bg-transparent"
                    }`}
                  >
                    LIVE OSM
                  </button>
                </div>
              </div>
            </div>
            {mapMode === "osm" ? (
              <OsmMap
                dmas={dmas}
                boundaries={boundaries}
                criticalSites={criticalSites}
                queue={queue}
              />
            ) : (
              <svg
                viewBox="0 0 500 320"
                className="w-full h-[270px] border border-[#111] bg-white"
                role="img"
                aria-label="Dhaka synthetic DMA topology map showing 2 polygons, 6 centroids, and critical sites"
              >
                <defs>
                  <pattern
                    id="hatch"
                    width="6"
                    height="6"
                    patternTransform="rotate(45)"
                    patternUnits="userSpaceOnUse"
                  >
                    <line x1="0" y1="0" x2="0" y2="6" stroke="#111" strokeWidth="1.5" />
                  </pattern>
                </defs>

                {boundaries.map((feature) => {
                  const ring = feature.geometry.coordinates[0] ?? [];
                  const points = ring
                    .map(([lon, lat]) => projectCoord(lat ?? 23.75, lon ?? 90.37).join(","))
                    .join(" ");
                  const q = queue.find((item) => item.dmaId === feature.properties.dma_id);
                  const isDegraded = q?.feedStatus === "stale" || q?.feedStatus === "offline";
                  return (
                    <polygon
                      key={feature.properties.dma_id}
                      points={points}
                      fill={isDegraded ? "url(#hatch)" : "#11111122"}
                      stroke="#111111"
                      strokeWidth="2"
                    />
                  );
                })}

                {dmas.map((dma) => {
                  const [cx, cy] = projectCoord(dma.centroidLat, dma.centroidLon);
                  const q = queue.find((item) => item.dmaId === dma.dmaId);
                  const isSuspected = q?.patterns.includes("physical_loss_uplift");
                  return (
                    <g key={dma.dmaId}>
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isSuspected ? 8 : 5}
                        fill={isSuspected ? "#111" : "#fff"}
                        stroke="#111"
                        strokeWidth="2"
                      />
                      <text x={cx + 10} y={cy + 4} fontSize="10" fontFamily="monospace" fill="#111">
                        {dma.dmaId.replace("DMA-", "")}
                      </text>
                    </g>
                  );
                })}

                {criticalSites.map((site) => {
                  const [sx, sy] = projectCoord(site.lat, site.lon);
                  return (
                    <g key={site.siteId}>
                      <rect
                        x={sx - 3}
                        y={sy - 3}
                        width="6"
                        height="6"
                        fill="#111"
                        stroke="#fff"
                        strokeWidth="1"
                      />
                      <title>
                        {site.siteId}: {site.name} ({site.siteType})
                      </title>
                    </g>
                  );
                })}
              </svg>
            )}
            <div className="text-[11.5px] text-[#7a7a7a] mt-2">
              {mapMode === "topology" ? (
                <>
                  ■ Black squares: Clinics / Schools / Hospitals (SITE-001..005). Hatched/shaded
                  boxes: GeoJSON polygons (`GUL-014`, `MDP-007`).
                </>
              ) : (
                <>
                  Live tiles © OpenStreetMap contributors. Markers reuse the queue&rsquo;s grayscale
                  encoding: solid = suspected loss, dashed ring = degraded feed; click a marker for
                  pattern + confidence.
                </>
              )}
            </div>
          </div>
        </div>

        {selectedDmaDetail && (
          <div className="pixel-card p-4 mb-8">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <b className="font-pixel text-[14px] uppercase">
                  {selectedDmaDetail.dma.dmaId} — Telemetry &amp; Provenance (obs_ts vs applied_ts)
                </b>
                <div className="text-[12px] text-[#7a7a7a]">
                  Last {Math.min(14, selectedDmaDetail.recentMetrics.length)} records ·
                  ground_truth_tag strictly stripped from API/inference
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDmaDetail(null)}
                className="pixel-btn pixel-btn-outline text-[11px] px-2.5 py-1"
              >
                Close
              </button>
            </div>

            {selectedDmaDetail.recentMetrics.length >= 2 && (
              <div className="border border-[#111] bg-[#f7f7f7] p-3 mb-3">
                {(() => {
                  const series = selectedDmaDetail.recentMetrics.slice(-14);
                  const nfVals = series.map((m) => m.nightFlowKlH);
                  const sortedNf = [...nfVals].sort((a, b) => a - b);
                  const baselineNf = sortedNf[Math.floor(sortedNf.length / 2)] ?? 0;
                  const maxNf = Math.max(...nfVals, baselineNf, 1);
                  const minNf = Math.min(...nfVals, baselineNf);
                  const span = Math.max(1, maxNf - minNf);
                  const w = 560;
                  const h = 92;
                  const padX = 16;
                  const padY = 12;
                  const points = series
                    .map((m, i) => {
                      const x = padX + (i / Math.max(1, series.length - 1)) * (w - padX * 2);
                      const y = h - padY - ((m.nightFlowKlH - minNf) / span) * (h - padY * 2);
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    })
                    .join(" ");
                  const baseY = h - padY - ((baselineNf - minNf) / span) * (h - padY * 2);
                  const latest = series[series.length - 1]!;
                  return (
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[11.5px] mb-1.5 flex-wrap">
                        <span>
                          <b>Night Flow Trend (kL/h):</b> latest{" "}
                          <b>{latest.nightFlowKlH.toFixed(1)}</b> vs median{" "}
                          <b>{baselineNf.toFixed(1)}</b>
                        </span>
                        <span className="text-[#7a7a7a]">
                          Latest Metered: {latest.meteredConsumptionKl} kL · Inflow:{" "}
                          {latest.inflowKl ?? "null"} kL
                        </span>
                      </div>
                      <svg
                        viewBox={`0 0 ${w} ${h}`}
                        className="w-full h-[88px] bg-white border border-[#c9c9c9]"
                        role="img"
                        aria-label={`Night flow trend for ${selectedDmaDetail.dma.dmaId}`}
                      >
                        <line
                          x1={padX}
                          y1={baseY}
                          x2={w - padX}
                          y2={baseY}
                          stroke="#7a7a7a"
                          strokeWidth="1"
                          strokeDasharray="4 3"
                        />
                        <polyline fill="none" stroke="#111111" strokeWidth="2.2" points={points} />
                        {series.map((m, i) => {
                          const x = padX + (i / Math.max(1, series.length - 1)) * (w - padX * 2);
                          const y = h - padY - ((m.nightFlowKlH - minNf) / span) * (h - padY * 2);
                          return (
                            <circle
                              key={`${m.ts}-${i}`}
                              cx={x}
                              cy={y}
                              r={i === series.length - 1 ? 4 : 2.5}
                              fill={i === series.length - 1 ? "#111" : "#fff"}
                              stroke="#111"
                              strokeWidth="1.5"
                            >
                              <title>
                                {formatUtcShort(m.obsTs)}: NF {m.nightFlowKlH} kL/h | Metered{" "}
                                {m.meteredConsumptionKl} | Inflow {m.inflowKl ?? "null"}
                              </title>
                            </circle>
                          );
                        })}
                      </svg>
                    </div>
                  );
                })()}
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-[#111] bg-white text-[12px]">
                <thead>
                  <tr className="bg-[#e9e9e9] border-b border-[#111] text-left">
                    <th className="p-2">obs_ts (UTC)</th>
                    <th className="p-2">applied_ts (UTC)</th>
                    <th className="p-2">Night Flow (kL/h)</th>
                    <th className="p-2">Metered (kL)</th>
                    <th className="p-2">Inflow (kL)</th>
                    <th className="p-2">Flags</th>
                    <th className="p-2">Source / Generated</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedDmaDetail.recentMetrics.slice(-10).map((m, idx) => (
                    <tr key={`${m.ts}-${m.source}-${idx}`} className="border-b border-[#c9c9c9]">
                      <td className="p-2">{formatUtcShort(m.obsTs)}</td>
                      <td className="p-2">{formatUtcShort(m.appliedTs)}</td>
                      <td className="p-2 font-bold">{m.nightFlowKlH}</td>
                      <td className="p-2">{m.meteredConsumptionKl}</td>
                      <td className="p-2">{m.inflowKl ?? "null (partial)"}</td>
                      <td className="p-2">{m.dataQualityFlags.join("|")}</td>
                      <td className="p-2">
                        {m.source} · generated={String(m.generated)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div id="quarantine" className="pt-2">
          <div className="flex items-center justify-between gap-3 flex-wrap mb-3">
            <div className="flex items-baseline gap-3 flex-wrap">
              <h3 className="font-pixel text-[18px] uppercase">
                Ingest Hardening &amp; Quarantine Log
              </h3>
              <span className="text-[12px] text-[#7a7a7a]">quirks handled, not cleaned away</span>
            </div>
            <div className="flex gap-2 flex-wrap">
              <button
                type="button"
                disabled={busy}
                onClick={() => void onRunInvalidIngest()}
                className="pixel-btn pixel-btn-outline text-[12px] px-3 py-1.5"
              >
                Re-test invalid_ingest.csv
              </button>
              <button
                type="button"
                disabled={runningHoldout}
                onClick={() => void runHoldout()}
                className="pixel-btn text-[12px] px-3 py-1.5"
              >
                {runningHoldout
                  ? "Running Holdout..."
                  : "Run Holdout Self-Test (BRD-005 / UTT-011)"}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mb-4">
            <span className="border border-[#111] bg-[#111] text-[#f5f5f5] px-2.5 py-0.5 text-[12px]">
              invalid_ingest.csv → {ingestRejects.length} rejected + logged
            </span>
            <span className="border border-[#111] bg-white px-2.5 py-0.5 text-[12px]">
              literal &quot;null&quot; → NULL (WO-9100, WO-9155)
            </span>
            <span className="border border-[#111] bg-white px-2.5 py-0.5 text-[12px]">
              flags &quot;a|b&quot; → string[]
            </span>
            <span className="border border-[#111] bg-white px-2.5 py-0.5 text-[12px]">
              language label distrusted → detect
            </span>
            <span className="border border-[#111] bg-white px-2.5 py-0.5 text-[12px]">
              cross-language dedup (TF-IDF + lexicon)
            </span>
            <span className="border border-[#111] bg-white px-2.5 py-0.5 text-[12px]">
              partial records accepted · confidence ↓
            </span>
            <span className="border border-[#111] bg-white px-2.5 py-0.5 text-[12px]">
              ground_truth_tag isolated from ranking
            </span>
            <span className="border border-[#111] bg-white px-2.5 py-0.5 text-[12px]">
              Mirpur alone → flagged review, not guessed
            </span>
          </div>

          {holdoutReport && (
            <div className="pixel-card p-4 mb-4">
              <div className="flex items-center justify-between mb-2">
                <b>Offline Holdout Self-Test (isolated from production queue)</b>
                <span className="border-2 border-[#111] bg-[#111] text-[#f5f5f5] px-2 py-0.5 text-[11px] font-bold">
                  {holdoutReport.allPassed ? "PASS 2/2" : "FAIL"}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[12.5px]">
                {holdoutReport.results.map((r) => (
                  <div key={r.dmaId} className="border border-[#111] bg-white p-2.5">
                    <b>{r.dmaId}</b> — NF {r.nightFlowKlH} vs {r.baselineNightFlow} ({r.upliftPct}
                    %) · inflow missing: <b>{String(r.inflowMissing)}</b> · flagged leak:{" "}
                    <b>{String(r.flaggedSuspectedLoss)}</b> · conf {r.confidence.toFixed(2)} (tag:{" "}
                    {r.expectedTag})
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="overflow-x-auto mb-6">
            <table className="w-full border-collapse bg-[#f7f7f7] border-2 border-[#111] text-[12.5px]">
              <thead>
                <tr className="bg-[#e9e9e9] border-b-2 border-[#111] text-left text-[11px] uppercase tracking-[0.07em]">
                  <th className="p-2.5">Source File</th>
                  <th className="p-2.5">Row #</th>
                  <th className="p-2.5">Field</th>
                  <th className="p-2.5">Rejection Reason</th>
                  <th className="p-2.5">Raw Input</th>
                </tr>
              </thead>
              <tbody>
                {ingestRejects.slice(0, 12).map((rej, idx) => (
                  <tr
                    key={`${rej.file}-${rej.rowIndex}-${idx}`}
                    className="border-b border-[#c9c9c9]"
                  >
                    <td className="p-2.5 font-bold whitespace-nowrap">{rej.file}</td>
                    <td className="p-2.5">{rej.rowIndex}</td>
                    <td className="p-2.5 font-bold">{rej.field}</td>
                    <td className="p-2.5">{rej.reason}</td>
                    <td className="p-2.5 font-mono text-[11px] text-[#3c3c3c]">
                      {JSON.stringify(rej.raw)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h4 className="font-pixel text-[14px] uppercase mb-2">
            Citizen Report NLP &amp; Gazetteer Trace ({reports.length} raw →{" "}
            {new Set(reports.map((r) => r.dupGroup)).size} unique)
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse bg-[#f7f7f7] border-2 border-[#111] text-[12px]">
              <thead>
                <tr className="bg-[#e9e9e9] border-b-2 border-[#111] text-left text-[11px] uppercase tracking-[0.06em]">
                  <th className="p-2">Report</th>
                  <th className="p-2">Text</th>
                  <th className="p-2">Label → Detected</th>
                  <th className="p-2">DMA Resolve</th>
                  <th className="p-2">Dedup Group</th>
                </tr>
              </thead>
              <tbody>
                {reports.slice(0, 15).map((r) => (
                  <tr key={r.reportId} className="border-b border-[#c9c9c9]">
                    <td className="p-2 font-bold whitespace-nowrap">{r.reportId}</td>
                    <td className="p-2">
                      {r.text}
                      {r.ambiguousIntent && (
                        <span className="ml-1.5 border border-[#111] px-1 text-[10px] bg-white">
                          ambiguous_intent
                        </span>
                      )}
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      {r.languageLabel} → <b>{r.languageDetected}</b>
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      {r.dmaResolved ?? "UNMAPPED"} ({r.resolveMethod})
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      {r.isDuplicate ? `dup → ${r.dupGroup}` : `root (${r.dupGroup})`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
