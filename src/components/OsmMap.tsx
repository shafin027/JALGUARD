"use client";

import { useEffect, useRef } from "react";
import type { LayerGroup, Map as LeafletMap } from "leaflet";
import type { CriticalSite, DmaBoundaryFeature, DmaMaster, QueueSnapshotRow } from "@/lib/types";

interface OsmMapProps {
  dmas: DmaMaster[];
  boundaries: DmaBoundaryFeature[];
  criticalSites: CriticalSite[];
  queue: QueueSnapshotRow[];
}

const OSM_TILES = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

/**
 * Live OpenStreetMap view (Leaflet loaded client-side only).
 *
 * Renders the 2 GeoJSON DMA polygons, all 8 DMA centroids and the 5 critical
 * sites over real OSM tiles; markers inherit the grayscale status encoding and
 * update whenever the queue changes (replay / case transition).
 *
 * Online requirement: OSM tiles need network access. The topology view (the
 * default in the Signals panel) is fully offline and remains the fallback.
 */
export function OsmMap({ dmas, boundaries, criticalSites, queue }: OsmMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const layerRef = useRef<LayerGroup | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const mod = await import("leaflet");
      const L = mod.default ?? mod;
      if (cancelled || !containerRef.current) return;

      if (!mapRef.current) {
        const map = L.map(containerRef.current, {
          scrollWheelZoom: false,
          zoomControl: true,
        }).setView([23.76, 90.39], 12);

        L.tileLayer(OSM_TILES, {
          maxZoom: 19,
          attribution: OSM_ATTRIBUTION,
          crossOrigin: true,
        }).addTo(map);

        layerRef.current = L.layerGroup().addTo(map);
        mapRef.current = map;
      }

      const map = mapRef.current;
      const layer = layerRef.current;
      if (!map || !layer) return;

      layer.clearLayers();

      for (const feature of boundaries) {
        const ring = feature.geometry.coordinates[0] ?? [];
        const points = ring.map(
          ([lon, lat]) => [lat ?? 23.75, lon ?? 90.37] as [number, number],
        );
        if (points.length >= 3) {
          L.polygon(points, {
            color: "#111111",
            weight: 2,
            fillColor: "#111111",
            fillOpacity: 0.12,
          })
            .bindTooltip(`${feature.properties.dma_id} · ${feature.properties.name}`)
            .addTo(layer);
        }
      }

      for (const dma of dmas) {
        const q = queue.find((row) => row.dmaId === dma.dmaId);
        const suspected = q?.patterns.includes("physical_loss_uplift") === true;
        const degraded = q?.feedStatus === "stale" || q?.feedStatus === "offline";
        L.circleMarker([dma.centroidLat, dma.centroidLon], {
          radius: suspected ? 9 : 6,
          color: "#111111",
          weight: 2,
          fillColor: suspected ? "#111111" : "#ffffff",
          fillOpacity: 1,
          dashArray: degraded ? "4 3" : undefined,
        })
          .bindPopup(
            `<b>${dma.dmaId}</b><br/>${dma.name}<br/>` +
              `${q?.patternLabel ?? "within baseline"} · conf ${q?.confidence?.toFixed(2) ?? "—"} · ${q?.feedStatus ?? "live"}`,
          )
          .addTo(layer);
      }

      for (const site of criticalSites) {
        L.marker([site.lat, site.lon], {
          icon: L.divIcon({
            className: "",
            html: '<div style="width:8px;height:8px;background:#111;border:2px solid #fff;box-shadow:0 0 0 1px #111"></div>',
            iconSize: [12, 12],
            iconAnchor: [6, 6],
          }),
        })
          .bindTooltip(`${site.siteId}: ${site.name} (${site.siteType})`)
          .addTo(layer);
      }

      // The parent panel can resize when the toggle flips; keep tiles aligned.
      map.invalidateSize();
    })();

    return () => {
      cancelled = true;
    };
  }, [dmas, boundaries, criticalSites, queue]);

  useEffect(() => {
    return () => {
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="w-full h-[270px] border border-[#111] bg-white z-0"
      aria-label="Live OpenStreetMap view of DMA topology, centroids and critical sites"
    />
  );
}
