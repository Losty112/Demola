"use client";
import { useMemo } from "react";
import { BaseMap } from "@/components/maps/BaseMap";
import { MAP_ATTRIBUTION, fitView, projectView } from "@/lib/closure/geo";
import type { ScenarioResult, Ward } from "@/lib/closure/types";
import { STATUS_META, capacityStatus } from "@/lib/closure/status";
import { formatInt } from "@/lib/format";
import { FOCUS } from "./ui";

export type MapView = "baseline" | "after";

/** Rounded to 0.1 px: Node and the browser differ in the last float digits, which would break hydration. */
const px = (v: number) => Math.round(v * 10) / 10;
const W = 640;
const H = 440;
const PAD = 26;
const radius = (beds: number) => 4 + Math.sqrt(beds) * 1.2;

/** Dark text with a white halo: readable on the light street map. */
const HALO = { paintOrder: "stroke", stroke: "#ffffff", strokeWidth: 3.5, strokeLinejoin: "round" } as const;

/**
 * Simplified regional ward map.
 *  - Circle colour = capacity status (green / yellow / red) for the chosen view.
 *  - Only the ward name is printed; occupancy and details appear for the focused ward.
 *  - Patient-flow arrows are drawn ON DEMAND: for the focused ward (hover, keyboard focus or
 *    click) or for every ward when `showAllFlows` is on. They never show in the baseline view.
 */
export function NetworkMap({ wards, result, view, focusId, onFocus, onSelect, selectedId, showAllFlows, compact = false, title }: {
  wards: Ward[];
  result: ScenarioResult;
  view: MapView;
  /** Ward currently hovered / focused / selected (drives the flows) */
  focusId: string | null;
  onFocus: (id: string | null) => void;
  onSelect: (id: string) => void;
  selectedId: string | null;
  showAllFlows: boolean;
  compact?: boolean;
  title: string;
}) {
  // Same Web-Mercator frame as the street map underneath, so every ward sits on its real location
  const mapView = useMemo(() => fitView(wards, W, H, PAD, { lat: 0.01, lon: 0.03 }), [wards]);
  const project = (lat: number, lon: number) => projectView(mapView, lat, lon).map(px) as [number, number];
  const maxTotal = Math.max(1, ...result.used.map((u) => u.total));
  const [sx, sy] = project(result.src.lat, result.src.lon);
  const isAfter = view === "after";
  const closed = result.cfg.type === "close";

  const occOf = (w: Ward) => (isAfter ? result.used.find((u) => u.site.id === w.id)?.occAfter ?? w.occ : w.occ);

  // Which flows are visible?
  const flows = !isAfter ? [] : result.used.filter((u) => showAllFlows || focusId === result.src.id || focusId === u.site.id);

  return (
    <div className="relative w-full overflow-hidden rounded-xl" style={{ aspectRatio: `${W} / ${H}` }}>
    <BaseMap view={mapView} />
    <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" role="group" aria-label={title}
      onMouseLeave={() => onFocus(null)}>
      <defs>
        <marker id={`arrow-${view}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="11" markerHeight="11" orient="auto" markerUnits="userSpaceOnUse">
          <path d="M0,0 L10,5 L0,10 z" fill="#1f5fbf" />
        </marker>
      </defs>

      <text x={W - 8} y={H - 7} textAnchor="end" fontSize={9} fill="#5b6472" style={HALO} aria-hidden="true">{MAP_ATTRIBUTION}</text>

      {/* Flow arrows (on demand) */}
      {flows.map((u) => {
        const [px, py] = project(u.site.lat, u.site.lon);
        const dx = px - sx, dy = py - sy, len = Math.hypot(dx, dy) || 1;
        const r = radius(u.site.beds);
        return (
          <line key={u.site.id} x1={sx + (dx / len) * 14} y1={sy + (dy / len) * 14} x2={px - (dx / len) * (r + 3)} y2={py - (dy / len) * (r + 3)}
            stroke="#2b7de9" strokeOpacity={0.9} className="flow-line" strokeWidth={2 + (compact ? 6 : 9) * (u.total / maxTotal)} markerEnd={`url(#arrow-${view})`} pointerEvents="none" />
        );
      })}

      {wards.map((w) => {
        const [x, y] = project(w.lat, w.lon);
        const r = radius(w.beds);
        const isSrc = w.id === result.src.id;
        const status = capacityStatus(occOf(w));
        const meta = STATUS_META[status];
        const recv = result.used.find((u) => u.site.id === w.id);
        const active = focusId === w.id || selectedId === w.id;
        const hollow = isSrc && isAfter; // source ward after the change: shown as an empty outline
        const detail = recv && isAfter
          ? `+${formatInt(recv.total)} patients/yr, occupancy ${Math.round(w.occ * 100)}% to ${Math.round(recv.occAfter * 100)}%`
          : `${w.beds} beds, occupancy ${Math.round(w.occ * 100)}%`;
        // Labels on the left half sit to the left of the node, so they never run off the map
        const left = x > W * 0.7;
        return (
          <g key={w.id} role="button" tabIndex={0} aria-pressed={selectedId === w.id}
            aria-label={`${w.short}: ${meta.label}. ${detail}${isSrc ? ". Ward under decision" : ""}`}
            className={`cursor-pointer ${FOCUS}`}
            onMouseEnter={() => onFocus(w.id)} onFocus={() => onFocus(w.id)} onBlur={() => onFocus(null)}
            onClick={() => onSelect(w.id)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(w.id); } }}>
            {/* generous invisible hit area for touch */}
            <circle cx={x} cy={y} r={Math.max(r + 8, 18)} fill="transparent" />
            {active && <circle cx={x} cy={y} r={r + 5} fill="none" stroke="#1f5fbf" strokeWidth={2.5} />}
            {hollow ? (
              <circle cx={x} cy={y} r={r} fill="#fff" stroke="#38404d" strokeWidth={2} strokeDasharray={closed ? undefined : "4 3"} />
            ) : (
              <circle cx={x} cy={y} r={r} fill={meta.fill} fillOpacity={0.95} stroke="#fff" strokeWidth={1.5} style={{ transition: "fill .6s ease" }} />
            )}
            {/* glyph inside the node: status is readable without colour */}
            {!hollow && r >= 9 && <text x={x} y={y + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff" pointerEvents="none">{meta.glyph}</text>}
            {hollow && closed && (
              <path d={`M${x - r * 0.5},${y - r * 0.5} L${x + r * 0.5},${y + r * 0.5} M${x + r * 0.5},${y - r * 0.5} L${x - r * 0.5},${y + r * 0.5}`} stroke="#e5484d" strokeWidth={2.5} strokeLinecap="round" />
            )}
            <text x={left ? x - r - 6 : x + r + 6} y={y + 4} textAnchor={left ? "end" : "start"} fontSize={compact ? 11 : 12} fontWeight={600} fill="#0b1220" pointerEvents="none" style={HALO}>
              {w.short}
            </text>
            {/* the one extra line of detail appears only for the focused ward */}
            {active && !compact && (
              <text x={left ? x - r - 6 : x + r + 6} y={y + 19} textAnchor={left ? "end" : "start"} fontSize={10.5} fill="#38404d" pointerEvents="none" style={HALO}>
                {recv && isAfter ? `+${formatInt(recv.total)} → ${Math.round(recv.occAfter * 100)}%` : `${Math.round(occOf(w) * 100)}%`}
              </text>
            )}
          </g>
        );
      })}
    </svg>
    </div>
  );
}
