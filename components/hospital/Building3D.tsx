"use client";
import { useId, useRef, useState } from "react";
import { floorPlan, type Param, type SectionView } from "@/lib/hospital/energy";

/** Section colours: light blue = within the benchmark, red = alert. */
export const OK_FILL = "#7fd3ff";
export const ALERT_FILL = "#ff4d55";

const W = 760, H = 540;
/**
 * Model units: building length along x, depth along z, distance between the drawn floor plates,
 * height of the drawn walls, corridor width. Floors float apart like an exploded architect's drawing.
 */
const LEN = 12, DEPTH = 4.2, LEVEL = 3, WALL = 0.38, CORRIDOR = 0.7;
const TILT = (25 * Math.PI) / 180;
const LINE = "#7fd3ff";

type V3 = [number, number, number];
const px = (v: number) => Math.round(v * 10) / 10;

/**
 * The building as a blueprint, floor by floor — the same drawn style as the start-page video: glowing line
 * work on dark navy, each floor a floor plan (outer walls, corridor, rooms) floating above the one below.
 * Each section's area is tinted: red = its use of the chosen parameter is too high against the benchmark,
 * light blue = fine. Drag or use the slider to turn the building; click a section to open it.
 */
export function Building3D({ sections, param, selected, onSelect }: {
  sections: SectionView[]; param: Param | "all"; selected: string | null; onSelect: (code: string) => void;
}) {
  const uid = useId().replace(/:/g, "");
  const [yaw, setYaw] = useState(-28);
  const drag = useRef<{ x: number; yaw: number; moved: boolean } | null>(null);
  const { floors, placed } = floorPlan(sections);
  const byCode = Object.fromEntries(sections.map((s) => [s.code, s]));
  const isAlert = (s: SectionView) => (param === "all" ? s.anyAlert : s.alert[param]);

  const top = (floors.length - 1) * LEVEL + WALL;
  const th = (yaw * Math.PI) / 180;
  const cos = Math.cos(th), sin = Math.sin(th), ct = Math.cos(TILT), st = Math.sin(TILT);
  // Rotate around the vertical axis, then tilt towards the viewer
  const rot = ([x, y, z]: V3): [number, number] => {
    const xr = x * cos - z * sin, zr = x * sin + z * cos;
    return [xr, y * ct - zr * st];
  };
  const reach = Math.hypot(LEN, DEPTH) / 2;
  const S = Math.min((W - 150) / (2 * reach), (H - 40) / (top * ct + 2 * reach * st));
  const P = (p: V3) => { const [x, y] = rot(p); return `${px(W / 2 + 40 + x * S)},${px(H / 2 - (y - (top * ct) / 2) * S)}`; };
  const xy = (p: V3) => P(p).split(",").map(Number) as [number, number];
  const poly = (pts: V3[]) => pts.map(P).join(" ");
  const line = (a: V3, b: V3) => { const [x1, y1] = xy(a), [x2, y2] = xy(b); return { x1, y1, x2, y2 }; };

  const X = (f: number, shrink = 0) => -LEN / 2 + (shrink + f * (1 - 2 * shrink)) * LEN;
  const z0 = -DEPTH / 2, z1 = DEPTH / 2, c0 = -CORRIDOR / 2, c1 = CORRIDOR / 2;

  // Blueprint grid on the ground, under the building
  const grid: { x1: number; y1: number; x2: number; y2: number }[] = [];
  for (let g = -8; g <= 8; g += 1) {
    grid.push(line([g, -0.4, -4.5], [g, -0.4, 4.5]));
    if (Math.abs(g) <= 4.5) grid.push(line([-8, -0.4, g], [8, -0.4, g]));
  }

  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full touch-none select-none rounded-xl" style={{ background: "radial-gradient(ellipse at 50% 40%, #0b2236 0%, #06121f 60%, #040b14 100%)" }}
        role="group" aria-label="Blueprint of the building by floor: each section tinted red when its consumption is too high"
        onPointerDown={(e) => { drag.current = { x: e.clientX, yaw, moved: false }; }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || !(e.buttons & 1)) return;
          const dx = e.clientX - d.x;
          if (Math.abs(dx) > 3) d.moved = true;
          setYaw(Math.max(-180, Math.min(180, d.yaw + dx * 0.4)));
        }}
        onPointerUp={() => { setTimeout(() => { drag.current = null; }, 0); }}
        onPointerLeave={() => { drag.current = null; }}>
        <defs>
          <filter id={`glow-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.2" result="b" />
            <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>

        <g stroke={LINE} strokeOpacity={0.09} strokeWidth={1}>{grid.map((l, i) => <line key={i} {...l} />)}</g>

        {/* Dashed risers at the corners: the floors belong to one building */}
        <g stroke={LINE} strokeOpacity={0.35} strokeWidth={1} strokeDasharray="3 4">
          {([[-LEN / 2, z0], [LEN / 2, z0], [LEN / 2, z1], [-LEN / 2, z1]] as const).map(([x, z], i) => <line key={i} {...line([x, 0, z], [x, (floors.length - 2) * LEVEL + WALL, z])} />)}
        </g>

        {floors.map((fl) => {
          const y = fl.index * LEVEL;
          const mgt = fl.codes.length === 1 && fl.codes[0] === "MGT";
          const sh = mgt ? 0.2 : 0;
          const a = X(0, sh), b = X(1, sh);
          const secs = placed.filter((p) => p.floor === fl.index);
          // Room partitions: every ~1 unit along both sides of the corridor
          const rooms: number[] = [];
          for (let x = a + 1; x < b - 0.4; x += 1) rooms.push(x);
          const [lx, ly] = ([[a, y, z0], [b, y, z0], [b, y, z1], [a, y, z1]] as V3[]).map(xy).sort((m, n) => m[0] - n[0])[0];
          return (
            <g key={fl.index}>
              {/* floor plate */}
              <polygon points={poly([[a, y, z0], [b, y, z0], [b, y, z1], [a, y, z1]])} fill="#0a2a44" fillOpacity={0.55} stroke={LINE} strokeOpacity={0.5} strokeWidth={1} />

              {/* section areas: tint + click target */}
              {secs.map((p) => {
                const s = byCode[p.code];
                const alert = isAlert(s);
                const sel = selected === p.code;
                const col = alert ? ALERT_FILL : OK_FILL;
                const xa = X(p.x0, sh), xb = X(p.x1, sh);
                return (
                  <polygon key={p.code} points={poly([[xa, y, z0], [xb, y, z0], [xb, y, z1], [xa, y, z1]])}
                    fill={col} fillOpacity={alert ? (sel ? 0.5 : 0.34) : (sel ? 0.32 : 0.14)} stroke="none"
                    role="button" tabIndex={0} aria-pressed={sel} className="cursor-pointer outline-none" style={{ transition: "fill .4s ease, fill-opacity .3s ease" }}
                    aria-label={`${s.name}: ${alert ? "too high" : "within the benchmark"}`}
                    onClick={() => { if (!drag.current?.moved) onSelect(p.code); }}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(p.code); } }} />
                );
              })}

              {/* drawn floor plan: corridor and room partitions */}
              <g stroke={LINE} strokeOpacity={0.45} strokeWidth={0.9} pointerEvents="none">
                <line {...line([a, y, c0], [b, y, c0])} />
                <line {...line([a, y, c1], [b, y, c1])} />
                {rooms.map((x) => <g key={x}><line {...line([x, y, z0], [x, y, c0])} /><line {...line([x, y, c1], [x, y, z1])} /></g>)}
              </g>

              {/* walls: outer walls and section borders, drawn as glowing line work */}
              <g filter={`url(#glow-${uid})`} pointerEvents="none" strokeLinejoin="round">
                {secs.map((p) => {
                  const alert = isAlert(byCode[p.code]);
                  const sel = selected === p.code;
                  const xa = X(p.x0, sh), xb = X(p.x1, sh);
                  const col = alert ? ALERT_FILL : LINE;
                  const yt = y + WALL;
                  return (
                    <g key={p.code} stroke={sel ? "#ffffff" : col} strokeWidth={sel ? 2.2 : alert ? 1.8 : 1.3} fill="none">
                      <polygon points={poly([[xa, yt, z0], [xb, yt, z0], [xb, yt, z1], [xa, yt, z1]])} />
                      <polygon points={poly([[xa, y, z0], [xb, y, z0], [xb, y, z1], [xa, y, z1]])} strokeOpacity={0.6} />
                      {([[xa, z0], [xb, z0], [xb, z1], [xa, z1]] as const).map(([x, z], i) => <line key={i} {...line([x, y, z], [x, yt, z])} />)}
                    </g>
                  );
                })}
              </g>

              <text x={Math.max(80, lx - 12)} y={ly + 4} textAnchor="end" fontSize={10.5} letterSpacing="0.12em" fill={LINE} fillOpacity={0.8} pointerEvents="none">
                {fl.label.replace(" · management", "").toUpperCase()}
              </text>
            </g>
          );
        })}
        {floors.map((fl) => {
          const y = fl.index * LEVEL;
          const sh = fl.codes.length === 1 && fl.codes[0] === "MGT" ? 0.2 : 0;
          const secs = placed.filter((p) => p.floor === fl.index);
          return (
            <g key={`labels-${fl.index}`}>
                {/* labels last, so no floor plate covers a name */}
                {secs.map((p) => {
                  const s = byCode[p.code];
                  const alert = isAlert(s);
                  const [tx, ty] = xy([(X(p.x0, sh) + X(p.x1, sh)) / 2, y + WALL, (z0 + c0) / 2]);
                  return (
                    <text key={`l-${p.code}`} x={tx} y={ty + 4} textAnchor="middle" fontSize={12} fontWeight={700} letterSpacing="0.08em" pointerEvents="none"
                      fill={alert ? "#ffd1d3" : "#d9f2ff"} style={{ paintOrder: "stroke", stroke: "#06121f", strokeWidth: 3.5, strokeLinejoin: "round" }}>{p.code}</text>
                  );
                })}
            </g>
          );
        })}
      </svg>
      <label className="flex items-center gap-3 text-xs text-muted">
        <span className="shrink-0">Turn the building</span>
        <input type="range" min={-180} max={180} step={1} value={Math.round(yaw)} onChange={(e) => setYaw(Number(e.target.value))} className="w-full" aria-label="Rotation of the building in degrees" />
        <button type="button" onClick={() => setYaw(-28)} className="shrink-0 rounded-full bg-brand-50 px-2.5 py-1 text-brand-700 hover:bg-brand-100">Reset</button>
      </label>
    </div>
  );
}
