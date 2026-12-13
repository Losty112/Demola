"use client";
import { useMemo } from "react";
import { BaseMap } from "@/components/maps/BaseMap";
import { MAP_ATTRIBUTION, fitView, projectView } from "@/lib/closure/geo";

export interface MapPoint {
  id: string;
  label: string;
  /** One or two characters drawn inside the circle (e.g. "A"); the full label shows when selected */
  short?: string;
  lat: number;
  lon: number;
  /** Circle area grows with this (e.g. beds); 0 = hospital has no such ward (drawn as a small ring) */
  size: number;
  color: string;
  /** Short text inside / next to the circle when focused */
  detail: string;
  own?: boolean;
}

/** Rounded to 0.1 px: Node and the browser differ in the last float digits, which would break hydration. */
const px = (v: number) => Math.round(v * 10) / 10;
const W = 640, H = 420, PAD = 34;
/** Dark text with a white halo: readable on the light street map. */
const HALO = { paintOrder: "stroke", stroke: "#ffffff", strokeWidth: 3.5, strokeLinejoin: "round" } as const;

/**
 * Map of hospitals. Circle size = the chosen figure, colour = its status. Click (or Enter) a hospital to select it.
 * Labels stay short; the detail line appears for the selected hospital only.
 */
export function HospitalMap({ points, selectedId, onSelect, title, maxSize }: {
  points: MapPoint[]; selectedId: string | null; onSelect: (id: string | null) => void; title: string; maxSize?: number;
}) {
  // The projection depends only on where the hospitals are, not on the chosen figure
  const key = points.map((p) => `${p.lat},${p.lon}`).join("|");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const view = useMemo(() => fitView(points, W, H, PAD), [key]);
  const project = (lat: number, lon: number) => projectView(view, lat, lon).map(px) as [number, number];
  const top = maxSize ?? Math.max(1, ...points.map((p) => p.size));
  const r = (size: number) => (size <= 0 ? 6 : 9 + Math.sqrt(size / top) * 13);

  return (
    <div className="relative w-full overflow-hidden rounded-xl" style={{ aspectRatio: `${W} / ${H}` }}>
    <BaseMap view={view} />
    <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" role="group" aria-label={title}>
      <text x={W - 8} y={H - 7} textAnchor="end" fontSize={9} fill="#5b6472" style={HALO} aria-hidden="true">{MAP_ATTRIBUTION}</text>
      {[...points].sort((a, b) => (a.id === selectedId ? 1 : b.id === selectedId ? -1 : b.size - a.size)).map((p) => {
        const [x, y] = project(p.lat, p.lon);
        const rr = r(p.size);
        const sel = selectedId === p.id;
        return (
          <g key={p.id} role="button" tabIndex={0} aria-pressed={sel} aria-label={`${p.label}: ${p.detail}`} className="cursor-pointer outline-none"
            onClick={() => onSelect(sel ? null : p.id)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(sel ? null : p.id); } }}>
            <circle cx={x} cy={y} r={Math.max(rr + 6, 16)} fill="transparent" />
            {sel && <circle cx={x} cy={y} r={rr + 5} fill="none" stroke="#1f5fbf" strokeWidth={2.5} />}
            {p.size <= 0
              ? <circle cx={x} cy={y} r={rr} fill="#ffffff" stroke="#6b7482" strokeWidth={1.5} strokeDasharray="3 2" />
              : <circle cx={x} cy={y} r={rr} fill={p.color} fillOpacity={0.9} stroke={p.own ? "#0b1a33" : "#ffffff"} strokeWidth={p.own ? 3 : 1.5} style={{ transition: "r .5s ease, fill .5s ease" }} />}
            <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={800} fill="#fff" pointerEvents="none" style={{ paintOrder: "stroke", stroke: "#04070d", strokeWidth: 2.5 }}>{p.own ? "★" : p.short ?? ""}</text>
          </g>
        );
      })}
      {/* Labels in a second pass so no circle ever covers a name. The own hospital's name sits above its marker. */}
      {points.map((p) => {
        const sel = selectedId === p.id;
        if (!sel && !p.own) return null;
        const [x, y] = project(p.lat, p.lon);
        const rr = r(p.size);
        const left = x > W * 0.68;
        const tx = left ? x - rr - 6 : x + rr + 6;
        const anchor = left ? "end" : "start";
        return (
          <g key={`label-${p.id}`} pointerEvents="none">
            {sel
              ? <text x={tx} y={y + 4} textAnchor={anchor} fontSize={12} fontWeight={700} fill="#0b1220" style={HALO}>{p.own ? "Your hospital" : p.label}</text>
              : <text x={x} y={y - rr - 9} textAnchor="middle" fontSize={12} fontWeight={700} fill="#0b1220" style={HALO}>Your hospital</text>}
            {sel && <text x={tx} y={y + 19} textAnchor={anchor} fontSize={10.5} fill="#38404d" style={HALO}>{p.detail}</text>}
          </g>
        );
      })}
    </svg>
    </div>
  );
}
