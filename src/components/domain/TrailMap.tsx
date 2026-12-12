"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { formatKm } from "@/lib/format";
import type { GeoFeatureCollection, LngLat, TrailPoi } from "@/lib/types";
import styles from "./TrailMap.module.css";

export interface TrailMapProps {
  volcanoName: string;
  summit: LngLat;
  pois: TrailPoi[];
  poiInZoneIds: string[];
  hasSector: boolean;
  ariaLabel: string;
  geojson: {
    zones: GeoFeatureCollection;
    trail: GeoFeatureCollection;
    cut: GeoFeatureCollection;
    contours: GeoFeatureCollection;
  };
}

function collectAllCoords(
  summit: LngLat,
  pois: TrailPoi[],
  zones: GeoFeatureCollection
): LngLat[] {
  const pts: LngLat[] = [summit, ...pois.map((p) => p.coords)];
  for (const f of zones.features) {
    if (f.geometry.type === "Polygon") {
      for (const ring of f.geometry.coordinates) {
        for (const c of ring) pts.push(c);
      }
    }
  }
  return pts;
}

function SchematicFallback({
  summit,
  pois,
  poiInZoneIds,
  geojson,
  ariaLabel,
}: Omit<TrailMapProps, "volcanoName" | "hasSector">) {
  const { project, zonePaths, contourPaths, trailPoints, cutPoints, summitPt } =
    useMemo(() => {
      const all = collectAllCoords(summit, pois, geojson.zones);
      const lngs = all.map((p) => p[0]);
      const lats = all.map((p) => p[1]);
      const minLng = Math.min(...lngs);
      const maxLng = Math.max(...lngs);
      const minLat = Math.min(...lats);
      const maxLat = Math.max(...lats);
      const spanLng = Math.max(0.01, maxLng - minLng);
      const spanLat = Math.max(0.01, maxLat - minLat);
      const pad = 48;
      const w = 600 - pad * 2;
      const h = 440 - pad * 2;
      const scale = Math.min(w / spanLng, h / spanLat);
      const offsetX = pad + (w - spanLng * scale) / 2;
      const offsetY = pad + (h - spanLat * scale) / 2;

      const proj = ([lng, lat]: LngLat): [number, number] => [
        Number((offsetX + (lng - minLng) * scale).toFixed(1)),
        Number((440 - (offsetY + (lat - minLat) * scale)).toFixed(1)),
      ];

      const toPath = (ring: LngLat[]) =>
        ring
          .map((pt, i) => {
            const [x, y] = proj(pt);
            return `${i === 0 ? "M" : "L"}${x} ${y}`;
          })
          .join(" ") + " Z";

      const zPaths = geojson.zones.features.map((f, i) => ({
        key: `z-${i}`,
        kind: String(f.properties.kind ?? "radius"),
        d:
          f.geometry.type === "Polygon"
            ? toPath(f.geometry.coordinates[0] ?? [])
            : "",
      }));

      const cPaths = geojson.contours.features.map((f, i) => ({
        key: `c-${i}`,
        d:
          f.geometry.type === "LineString"
            ? f.geometry.coordinates
                .map((pt, idx) => {
                  const [x, y] = proj(pt);
                  return `${idx === 0 ? "M" : "L"}${x} ${y}`;
                })
                .join(" ")
            : "",
      }));

      const trailLine = geojson.trail.features[0];
      const tPts =
        trailLine?.geometry.type === "LineString"
          ? trailLine.geometry.coordinates
              .map((pt) => proj(pt).join(","))
              .join(" ")
          : "";

      const cutLine = geojson.cut.features[0];
      const ctPts =
        cutLine?.geometry.type === "LineString"
          ? cutLine.geometry.coordinates
              .map((pt) => proj(pt).join(","))
              .join(" ")
          : "";

      return {
        project: proj,
        zonePaths: zPaths,
        contourPaths: cPaths,
        trailPoints: tPts,
        cutPoints: ctPts,
        summitPt: proj(summit),
      };
    }, [summit, pois, geojson]);

  const [sx, sy] = summitPt;
  const summitTriangle = `${sx},${sy - 11} ${sx - 9},${sy + 6} ${sx + 9},${sy + 6}`;

  return (
    <svg
      viewBox="0 0 600 440"
      className={styles.svgFallback}
      role="img"
      aria-label={ariaLabel}
    >
      {contourPaths.map((c) => (
        <path
          key={c.key}
          d={c.d}
          fill="none"
          stroke="#C4D0C9"
          strokeWidth="1"
        />
      ))}
      {zonePaths.map((z) =>
        z.kind === "sector" ? (
          <path
            key={z.key}
            d={z.d}
            fill="#BE2E28"
            fillOpacity="0.06"
            stroke="#BE2E28"
            strokeOpacity="0.5"
            strokeWidth="1.5"
            strokeDasharray="6 5"
          />
        ) : (
          <path
            key={z.key}
            d={z.d}
            fill="#BE2E28"
            fillOpacity="0.14"
            stroke="#BE2E28"
            strokeWidth="2"
          />
        )
      )}
      {trailPoints ? (
        <polyline
          points={trailPoints}
          fill="none"
          stroke="#2F6688"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      {cutPoints ? (
        <polyline
          points={cutPoints}
          fill="none"
          stroke="#BE2E28"
          strokeWidth="8.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : null}
      <polygon points={summitTriangle} fill="#1C2A33" />
      {pois.map((poi) => {
        const [x, y] = project(poi.coords);
        const inZone = poiInZoneIds.includes(poi.id);
        return (
          <g key={poi.id}>
            <circle
              cx={x}
              cy={y}
              r="7"
              fill="#FFFFFF"
              stroke={inZone ? "#BE2E28" : "#2F6688"}
              strokeWidth="3"
            />
            <text
              x={x + 12}
              y={y + 5}
              fontSize="14"
              fontWeight="600"
              fill="#1C2A33"
              stroke="#E7EDE9"
              strokeWidth="4"
              style={{ paintOrder: "stroke" }}
            >
              {poi.name} · km {formatKm(poi.km)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function detectWebglSupport(): boolean {
  if (typeof document === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") || canvas.getContext("webgl")
    );
  } catch {
    return false;
  }
}

export function TrailMap(props: TrailMapProps) {
  const { summit, pois, poiInZoneIds, hasSector, ariaLabel, geojson } = props;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(() => !detectWebglSupport());

  useEffect(() => {
    const container = containerRef.current;
    if (!container || webglFailed) return;

    let map: MapLibreMap | null = null;
    const markers: Marker[] = [];

    try {
      setWorkerUrl("/maplibre-gl-worker.js");

      const style: StyleSpecification = {
        version: 8,
        sources: {
          contours: {
            type: "geojson",
            data: geojson.contours as unknown as GeoJSON.GeoJSON,
          },
          zones: {
            type: "geojson",
            data: geojson.zones as unknown as GeoJSON.GeoJSON,
          },
          trail: {
            type: "geojson",
            data: geojson.trail as unknown as GeoJSON.GeoJSON,
          },
          cut: {
            type: "geojson",
            data: geojson.cut as unknown as GeoJSON.GeoJSON,
          },
        },
        layers: [
          {
            id: "bg",
            type: "background",
            paint: { "background-color": "rgba(231, 237, 233, 0.55)" },
          },
          {
            id: "contours-line",
            type: "line",
            source: "contours",
            paint: {
              "line-color": "#C4D0C9",
              "line-width": 1,
            },
          },
          {
            id: "zone-sector-fill",
            type: "fill",
            source: "zones",
            filter: ["==", ["get", "kind"], "sector"],
            paint: {
              "fill-color": "#BE2E28",
              "fill-opacity": 0.06,
            },
          },
          {
            id: "zone-sector-line",
            type: "line",
            source: "zones",
            filter: ["==", ["get", "kind"], "sector"],
            paint: {
              "line-color": "#BE2E28",
              "line-opacity": 0.5,
              "line-width": 1.5,
              "line-dasharray": [4, 3],
            },
          },
          {
            id: "zone-radius-fill",
            type: "fill",
            source: "zones",
            filter: ["==", ["get", "kind"], "radius"],
            paint: {
              "fill-color": "#BE2E28",
              "fill-opacity": 0.14,
            },
          },
          {
            id: "zone-radius-line",
            type: "line",
            source: "zones",
            filter: ["==", ["get", "kind"], "radius"],
            paint: {
              "line-color": "#BE2E28",
              "line-width": 2,
            },
          },
          {
            id: "trail-line",
            type: "line",
            source: "trail",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": "#2F6688",
              "line-width": 4.5,
            },
          },
          {
            id: "cut-line",
            type: "line",
            source: "cut",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": "#BE2E28",
              "line-width": 8.5,
            },
          },
        ],
      };

      map = new MapLibreMap({
        container,
        style,
        center: summit,
        zoom: 11,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
      });

      map.addControl(
        new NavigationControl({ showCompass: false }),
        "top-right"
      );

      map.on("error", () => {
        // Keep map interactive if minor warnings occur
      });

      const allCoords = collectAllCoords(summit, pois, geojson.zones);
      const bounds = new LngLatBounds();
      for (const coord of allCoords) {
        bounds.extend(coord);
      }

      map.on("load", () => {
        if (!map) return;
        map.fitBounds(bounds, { padding: 48, duration: 0, maxZoom: 13.5 });

        const summitEl = document.createElement("div");
        summitEl.className = styles.summitMarker;
        summitEl.setAttribute("aria-hidden", "true");
        markers.push(
          new Marker({ element: summitEl, anchor: "bottom" })
            .setLngLat(summit)
            .addTo(map)
        );

        for (const poi of pois) {
          const el = document.createElement("div");
          el.className = styles.poiMarker;

          const dot = document.createElement("span");
          dot.className = poiInZoneIds.includes(poi.id)
            ? `${styles.poiDot} ${styles.poiDotInZone}`
            : styles.poiDot;

          const label = document.createElement("span");
          label.className = styles.poiLabel;
          label.textContent = `${poi.name} · km ${formatKm(poi.km)}`;

          el.appendChild(dot);
          el.appendChild(label);

          markers.push(
            new Marker({ element: el, anchor: "left", offset: [-7, 0] })
              .setLngLat(poi.coords)
              .addTo(map)
          );
        }
      });
    } catch {
      queueMicrotask(() => setWebglFailed(true));
    }

    return () => {
      for (const m of markers) m.remove();
      map?.remove();
    };
  }, [summit, pois, poiInZoneIds, geojson, webglFailed]);

  return (
    <div>
      <div className={styles.mapWrap} role="region" aria-label={ariaLabel}>
        {webglFailed ? (
          <SchematicFallback
            summit={summit}
            pois={pois}
            poiInZoneIds={poiInZoneIds}
            geojson={geojson}
            ariaLabel={ariaLabel}
          />
        ) : (
          <div ref={containerRef} className={styles.canvas} />
        )}
      </div>

      <div className={styles.legend} aria-hidden="true">
        <span className={styles.legendItem}>
          <i className={styles.swatchZone} />
          Zona dari teks rekomendasi
        </span>
        <span className={styles.legendItem}>
          <i className={styles.swatchTrail} />
          Jalur uji, bukan jalur resmi
        </span>
        <span className={styles.legendItem}>
          <i className={styles.swatchCut} />
          Bagian jalur di zona
        </span>
        {hasSector ? (
          <span className={styles.legendItem}>
            <i className={styles.swatchSector} />
            Sektor, lebar 45° perkiraan
          </span>
        ) : null}
      </div>
    </div>
  );
}
