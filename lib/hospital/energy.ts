import type { Row } from "./datasets";
import { SECTION_BY_CODE } from "./departments";

/**
 * Energy by section: electricity, heating and water for every section of the building (each ward plus
 * the management floor), per m² of floor area, against a best-practice benchmark hospital.
 *
 * The benchmark is synthetic but consistent: typical best-practice intensities per kind of section
 * (operating theatres and intensive care need much more ventilation and power than a ward or an office),
 * scaled so that the whole benchmark hospital matches the electricity + heating benchmark used everywhere
 * else in the app (Benchmark page, "My hospital"). Values are per m² and year.
 */
export type Param = "electricity" | "heat" | "water";

export const PARAMS: { key: Param; label: string; unit: string; perM2Unit: string; column: string; icon: "bolt" | "flame" | "drop"; color: string; digits: number }[] = [
  { key: "electricity", label: "Electricity", unit: "kWh", perM2Unit: "kWh/m²", column: "electricity_kwh", icon: "bolt", color: "#e8920f", digits: 0 },
  { key: "heat", label: "Heating", unit: "kWh", perM2Unit: "kWh/m²", column: "heat_kwh", icon: "flame", color: "#e5484d", digits: 0 },
  { key: "water", label: "Water", unit: "m³", perM2Unit: "m³/m²", column: "water_m3", icon: "drop", color: "#0aa5c2", digits: 2 },
];
export const PARAM_BY_KEY = Object.fromEntries(PARAMS.map((p) => [p.key, p])) as Record<Param, (typeof PARAMS)[number]>;

/**
 * Best-practice intensity per section, before scaling (electricity kWh/m², heating kWh/m², water m³/m²).
 * The shape follows the usual pattern in hospital energy benchmarks: operating theatres and intensive care
 * use 2–3× the electricity of a normal ward, offices about half. The exact numbers are synthetic and meant
 * to be agreed with the technical department.
 */
const BEST_PRACTICE: Record<string, [number, number, number]> = {
  INT: [72, 145, 1.85],
  SUR: [128, 180, 2.2],
  ORT: [80, 145, 1.8],
  CAR: [98, 145, 1.85],
  NEU: [74, 142, 1.75],
  ONC: [94, 142, 1.95],
  PED: [70, 156, 2.1],
  OBG: [78, 152, 2.3],
  ICU: [178, 198, 2.65],
  GER: [61, 147, 1.95],
  PSY: [53, 136, 1.6],
  MGT: [47, 100, 0.65],
};
const DEFAULT_PRACTICE: [number, number, number] = [76, 145, 1.85];
/** Unscaled best-practice intensities of a section: [electricity, heating, water] per m². */
export const bestPractice = (code: string) => BEST_PRACTICE[code] ?? DEFAULT_PRACTICE;

/** A section is in alert when it uses this much more than its benchmark (20 % above). */
export const ALERT_RATIO = 1.2;

export interface SectionView {
  code: string;
  name: string;
  area: number;
  total: Record<Param, number>;
  perM2: Record<Param, number>;
  bench: Record<Param, number>;
  /** use ÷ benchmark per parameter (1 = on the benchmark) */
  ratio: Record<Param, number>;
  alert: Record<Param, boolean>;
  anyAlert: boolean;
}

/**
 * Sections with their intensities and benchmarks.
 * `benchEnergy` = the hospital-wide benchmark for electricity + heating (kWh/m²); the section benchmarks are
 * scaled so that, over this hospital's own floor areas, they add up to exactly that figure.
 */
export function sectionViews(rows: Row[], benchEnergy: number): SectionView[] {
  const base = rows.map((r) => ({ r, p: bestPractice(String(r.section)), area: Number(r.floor_area_m2) }));
  const areaSum = base.reduce((s, x) => s + x.area, 0);
  const rawEnergy = areaSum ? base.reduce((s, x) => s + x.area * (x.p[0] + x.p[1]), 0) / areaSum : 1;
  const scale = rawEnergy ? benchEnergy / rawEnergy : 1;
  return base.map(({ r, p, area }) => {
    const code = String(r.section);
    const total = { electricity: Number(r.electricity_kwh), heat: Number(r.heat_kwh), water: Number(r.water_m3) };
    const a = Math.max(1, area);
    const perM2 = { electricity: total.electricity / a, heat: total.heat / a, water: total.water / a };
    const bench = { electricity: p[0] * scale, heat: p[1] * scale, water: p[2] };
    const ratio = { electricity: perM2.electricity / bench.electricity, heat: perM2.heat / bench.heat, water: perM2.water / bench.water };
    const alert = { electricity: ratio.electricity > ALERT_RATIO, heat: ratio.heat > ALERT_RATIO, water: ratio.water > ALERT_RATIO };
    return { code, name: SECTION_BY_CODE[code]?.name ?? code, area, total, perM2, bench, ratio, alert, anyAlert: alert.electricity || alert.heat || alert.water };
  });
}

// ---------------------------------------------------------------------------------------------------
// Floor plan for the 3D view

/**
 * Which section goes where, bottom to top: acute care near the entrance on the lower floors,
 * wards above, the management floor on top. Sections the hospital does not have are skipped.
 */
const FLOOR_ORDER = ["ICU", "SUR", "CAR", "ORT", "INT", "NEU", "ONC", "PSY", "PED", "OBG", "GER"];

export interface PlacedSection { code: string; floor: number; x0: number; x1: number }
export interface Floor { index: number; label: string; codes: string[] }

/**
 * Splits the wards into floors of 3–4 sections (10 wards → 4 + 3 + 3) and puts the management floor on top.
 * Within a floor each section's width follows its floor area. Coordinates: x from 0 to 1 along the building.
 */
export function floorPlan(sections: SectionView[]): { floors: Floor[]; placed: PlacedSection[] } {
  const wards = sections.filter((s) => s.code !== "MGT")
    .sort((a, b) => rank(a.code) - rank(b.code));
  const nFloors = Math.max(1, Math.ceil(wards.length / 4));
  const floors: Floor[] = [];
  let i = 0;
  for (let f = 0; f < nFloors; f++) {
    const size = Math.ceil((wards.length - i) / (nFloors - f));
    floors.push({ index: f, label: `Floor ${f + 1}`, codes: wards.slice(i, i + size).map((s) => s.code) });
    i += size;
  }
  if (sections.some((s) => s.code === "MGT")) floors.push({ index: floors.length, label: `Floor ${floors.length + 1} · management`, codes: ["MGT"] });

  const byCode = Object.fromEntries(sections.map((s) => [s.code, s]));
  const placed: PlacedSection[] = floors.flatMap((fl) => {
    const total = fl.codes.reduce((s, c) => s + Math.max(1, byCode[c].area), 0);
    let x = 0;
    return fl.codes.map((c) => {
      const w = Math.max(1, byCode[c].area) / total;
      const p = { code: c, floor: fl.index, x0: x, x1: x + w };
      x += w;
      return p;
    });
  });
  return { floors, placed };
}

const rank = (code: string) => {
  const i = FLOOR_ORDER.indexOf(code);
  return i < 0 ? FLOOR_ORDER.length : i;
};
