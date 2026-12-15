import type { Param } from "./energy";
import { daysInMonth } from "./period";

/**
 * Day-by-day and hour-by-hour consumption, derived from the monthly meter readings.
 *
 * The meters are read once a month, so finer values are ESTIMATES: each month is split over its days
 * (weekdays busier than weekends, heating following the weather), each day over its 24 hours with a
 * typical hospital load curve. The split always adds back up exactly to the measured total, so the
 * month, day and hour views tell one consistent story. Deterministic: the same numbers on every load.
 * Once interval (smart) meter data is uploaded, it replaces these estimates.
 */

/** Relative use per hour, 0..23 (normalised later). */
const HOURLY: Record<Param, number[]> = {
  // Base load all night (ICU, servers, ventilation), day peak with theatres, imaging and outpatients
  electricity: [0.72, 0.7, 0.69, 0.69, 0.7, 0.74, 0.86, 1.04, 1.22, 1.3, 1.32, 1.3, 1.26, 1.28, 1.3, 1.27, 1.18, 1.06, 0.98, 0.94, 0.9, 0.85, 0.8, 0.75],
  // Boilers ramp up before the morning shift, ease off in the warmer afternoon
  heat: [0.92, 0.9, 0.9, 0.92, 1.02, 1.24, 1.38, 1.36, 1.22, 1.08, 1.0, 0.94, 0.9, 0.88, 0.88, 0.9, 0.96, 1.02, 1.04, 1.02, 0.98, 0.96, 0.94, 0.92],
  // Washing and showers in the morning round, kitchens at noon, evening round
  water: [0.36, 0.3, 0.28, 0.28, 0.34, 0.6, 1.3, 1.72, 1.6, 1.32, 1.2, 1.28, 1.36, 1.18, 1.06, 1.02, 1.08, 1.2, 1.34, 1.2, 0.96, 0.76, 0.56, 0.42],
};

/** Weekend use compared with a weekday. */
const WEEKEND: Record<Param, number> = { electricity: 0.84, heat: 0.97, water: 0.86 };
/** Day-to-day spread (weather for heating, activity for the rest). */
const SPREAD: Record<Param, number> = { electricity: 0.035, heat: 0.14, water: 0.05 };

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const seedOf = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** Day of the week of "2026-01" day d (0 = Sunday). */
export const weekdayOf = (month: string, day: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day)).getUTCDay();
};
export const weekdayName = (month: string, day: number) => WEEKDAY[weekdayOf(month, day)];

/** The month's total split over its days: one value per day, adding up to `total`. */
export function dailySplit(month: string, param: Param, total: number): number[] {
  const r = rng(seedOf(`${month}|${param}`));
  // Heating follows the weather, which moves in spells of a few days rather than day by day
  let spell = 0;
  const w = Array.from({ length: daysInMonth(month) }, (_, i) => {
    spell = spell * 0.6 + (r() - 0.5) * 2 * SPREAD[param];
    const wd = weekdayOf(month, i + 1);
    return Math.max(0.2, (wd === 0 || wd === 6 ? WEEKEND[param] : 1) * (1 + spell));
  });
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => (x / sum) * total);
}

/** One day's total split over 24 hours, adding up to `total`. */
export function hourlySplit(month: string, day: number, param: Param, total: number): number[] {
  const r = rng(seedOf(`${month}-${day}|${param}|h`));
  const wd = weekdayOf(month, day);
  const weekend = wd === 0 || wd === 6;
  const w = HOURLY[param].map((v, h) => {
    // Weekends: the daytime peak is flatter (no planned surgery, no outpatients)
    const shaped = weekend && h >= 7 && h <= 18 ? 1 + (v - 1) * 0.45 : v;
    return Math.max(0.05, shaped * (1 + (r() - 0.5) * 0.06));
  });
  const sum = w.reduce((a, b) => a + b, 0);
  return w.map((x) => (x / sum) * total);
}
