"use client";
import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { Icon } from "@/components/ui/Icon";
import { formatInt } from "@/lib/format";
import { DAYS_IN_PERIOD, daysInMonth, monthYearLabel } from "@/lib/hospital/period";
import { ALERT_RATIO, PARAMS, PARAM_BY_KEY, floorPlan, sectionViews, type Param, type SectionView } from "@/lib/hospital/energy";
import type { Reference } from "@/lib/db/repository";
import { MonthlyBars } from "../charts";
import { ALERT_FILL, Building3D, OK_FILL } from "../Building3D";
import { Figure, NeedsData, PageShell, RequireProfile, Supplied } from "../shell";

type Kind = Param;
const KINDS: { key: Kind; label: string; unit: string; perBedUnit: string; icon: "bolt" | "flame" | "drop"; color: string; scale: number }[] = [
  { key: "electricity", label: "Electricity", unit: "kWh", perBedUnit: "kWh", icon: "bolt", color: "#e8920f", scale: 1 },
  { key: "heat", label: "Heating", unit: "kWh", perBedUnit: "kWh", icon: "flame", color: "#e5484d", scale: 1 },
  { key: "water", label: "Water", unit: "m³", perBedUnit: "litres", icon: "drop", color: "#0aa5c2", scale: 1000 },
];

const fmtPerM2 = (p: Param, v: number) => (PARAM_BY_KEY[p].digits ? v.toFixed(PARAM_BY_KEY[p].digits) : formatInt(v));
const pctOver = (r: number) => { const d = Math.round((r - 1) * 100); return d === 0 ? "±0%" : `${d > 0 ? "+" : "−"}${Math.abs(d)}%`; };

/**
 * Energy: electricity, heating and water — per section of the building (each ward plus the management floor)
 * against a best-practice benchmark hospital, in a 3D view by floor; then the whole hospital per month.
 */
export function Energy({ reference }: { reference: Reference }) {
  const [kind, setKind] = useState<Kind>("electricity");
  const [param, setParam] = useState<Param | "all">("all");
  const [sel, setSel] = useState<string | null>(null);
  return (
    <PageShell title="Energy" icon="bolt" intro="Electricity, heating and water for every section of the hospital, against a best-practice benchmark hospital. Heating is compared per m² of floor area. A section turns red when it uses more than 20% above its benchmark.">
      <RequireProfile>
        {(s) => {
          const v = s.view;
          if (!v.has.energy && !v.has.sections) return <NeedsData needs={["energy", "sections"]} what="This page" />;
          const beds = v.totals.beds;
          const k = KINDS.find((x) => x.key === kind)!;
          const perBed = (total: number | null, scale: number) => (beds && total !== null ? (total * scale) / (beds * DAYS_IN_PERIOD) : null);
          const kwhPerM2 = v.totals.floorArea ? ((v.totals.electricity ?? 0) + (v.totals.heat ?? 0)) / v.totals.floorArea : null;
          const secs = s.data.sections ? sectionViews(s.data.sections.rows, reference.benchmark.energy) : null;
          const current = secs?.find((x) => x.code === sel) ?? secs?.find((x) => x.anyAlert) ?? secs?.[0] ?? null;
          const alerts = secs?.filter((x) => (param === "all" ? x.anyAlert : x.alert[param])) ?? [];
          return (
            <>
              {v.has.energy && (
                <div className="stagger grid gap-4 md:grid-cols-3">
                  {KINDS.map((x) => {
                    const total = v.totals[x.key];
                    const pb = perBed(total, x.scale);
                    return (
                      <Figure key={x.key} icon={x.icon} label={x.label}
                        value={x.key === "water" ? `${formatInt(total ?? 0)} m³` : `${formatInt((total ?? 0) / 1000)} MWh`}
                        hint={pb !== null ? <><b className="text-ink">{pb < 10 ? pb.toFixed(1) : formatInt(pb)} {x.perBedUnit}</b> per bed and day · 12 months</> : "per bed needs the wards data"} />
                    );
                  })}
                </div>
              )}

              {secs && current ? (
                <>
                  <div className="grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
                    <Card title="The building by floor" subtitle="One block per section. Drag or use the slider to turn it; click a block to see the section."
                      action={<span className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${alerts.length ? "bg-gap/20 text-gap" : "bg-par/20 text-par"}`}>{alerts.length ? `${alerts.length} alert${alerts.length === 1 ? "" : "s"}` : "No alerts"}</span>}>
                      <div className="mb-3 flex flex-wrap items-center gap-1.5" role="group" aria-label="Parameter to check">
                        {([{ key: "all", label: "All three", icon: null }, ...PARAMS.map((p) => ({ key: p.key, label: p.label, icon: p.icon }))] as const).map((x) => (
                          <button key={x.key} type="button" aria-pressed={param === x.key} onClick={() => setParam(x.key)}
                            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${param === x.key ? "bg-brand-500 text-white" : "bg-brand-50 text-brand-700 hover:bg-brand-100"}`}>
                            {x.icon && <Icon name={x.icon} className="h-3.5 w-3.5" />}{x.label}
                          </button>
                        ))}
                        <span className="ml-auto flex items-center gap-3 text-xs text-muted">
                          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={{ background: OK_FILL }} />Within benchmark</span>
                          <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm" style={{ background: ALERT_FILL }} />Alert: over +{Math.round((ALERT_RATIO - 1) * 100)}%</span>
                        </span>
                      </div>
                      <Building3D sections={secs} param={param} selected={current.code} onSelect={setSel} />
                    </Card>
                    <SectionDetail s={current} floor={floorPlan(secs).floors.find((f) => f.codes.includes(current.code))?.label ?? ""} />
                  </div>

                  <HeatingPerM2 secs={secs} selected={current.code} onSelect={setSel} />
                  <SectionTable secs={secs} selected={current.code} onSelect={setSel} />
                </>
              ) : <NeedsData needs={["sections"]} what="Energy by section and the 3D view" />}

              {v.has.energy && (
                <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                  <Card title="Per month" subtitle="Whole hospital">
                    <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Consumption to show">
                      {KINDS.map((x) => (
                        <button key={x.key} type="button" aria-pressed={x.key === kind} onClick={() => setKind(x.key)}
                          className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${x.key === kind ? "bg-brand-500 text-white" : "bg-brand-50 text-brand-700 hover:bg-brand-100"}`}>
                          <Icon name={x.icon} className="h-3.5 w-3.5" />{x.label}
                        </button>
                      ))}
                    </div>
                    <MonthlyBars unit={k.unit} data={v.months.map((m) => ({ month: m.month, value: m[kind] }))} series={[{ key: "value", label: k.label, color: k.color }]} height={280} />
                  </Card>
                  <Card title="Per bed and day, by month" subtitle={beds ? `${formatInt(beds)} licensed beds` : "Needs the wards data"}>
                    {beds ? (
                      <table className="w-full text-sm">
                        <thead><tr className="text-left text-xs text-muted"><th className="pb-2 font-medium">Month</th>{KINDS.map((x) => <th key={x.key} className="pb-2 text-right font-medium">{x.label} <span className="font-normal">({x.perBedUnit})</span></th>)}</tr></thead>
                        <tbody>
                          {v.months.map((m) => (
                            <tr key={m.month} className="border-t border-line">
                              <td className="py-1.5">{monthYearLabel(m.month)}</td>
                              {KINDS.map((x) => {
                                const val = m[x.key];
                                const pb = val === null ? null : (val * x.scale) / (beds * daysInMonth(m.month));
                                return <td key={x.key} className="py-1.5 text-right tabular-nums">{pb === null ? "—" : pb < 10 ? pb.toFixed(1) : formatInt(pb)}</td>;
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : <NeedsData needs={["wards"]} what="Consumption per bed" />}
                  </Card>
                </div>
              )}

              {kwhPerM2 !== null ? (
                <Card title="Whole hospital against the benchmark hospital" subtitle="Electricity + heating per m² of floor area and year">
                  <div className="flex flex-wrap items-center gap-6 text-sm">
                    <div><div className="font-display text-4xl text-watch">{formatInt(kwhPerM2)}</div><div className="text-xs text-muted">kWh/m² · your hospital</div></div>
                    <div><div className="font-display text-4xl text-brand-600">{formatInt(reference.benchmark.energy)}</div><div className="text-xs text-muted">kWh/m² · benchmark</div></div>
                    <p className="max-w-md text-ink/80">{kwhPerM2 > reference.benchmark.energy
                      ? `About ${formatInt((kwhPerM2 / reference.benchmark.energy - 1) * 100)}% above the benchmark. That gap is what an energy retrofit (heating, ventilation, building control) would aim to close.`
                      : "At or below the benchmark."}</p>
                  </div>
                </Card>
              ) : v.has.energy ? <NeedsData needs={["building"]} what="The benchmark comparison" /> : null}

              <div className="space-y-1"><Supplied id="energy" s={s} /><Supplied id="sections" s={s} /><Supplied id="building" s={s} /></div>
            </>
          );
        }}
      </RequireProfile>
    </PageShell>
  );
}

/** One section: the three parameters per m², each against its benchmark. */
function SectionDetail({ s, floor }: { s: SectionView; floor: string }) {
  return (
    <Card title={s.name} subtitle={`${floor} · ${formatInt(s.area)} m² · 12 months`}
      action={<span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold ${s.anyAlert ? "bg-gap/20 text-gap" : "bg-par/20 text-par"}`}>{s.anyAlert ? "Alert" : "OK"}</span>}>
      <div className="space-y-5">
        {PARAMS.map((p) => {
          const val = s.perM2[p.key], bench = s.bench[p.key], ratio = s.ratio[p.key], alert = s.alert[p.key];
          const max = Math.max(val, bench) * 1.15;
          return (
            <div key={p.key}>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-1.5 font-medium"><span style={{ color: p.color }}><Icon name={p.icon} className="h-4 w-4" /></span>{p.label}</span>
                <span className={`text-xs font-semibold ${alert ? "text-gap" : ratio > 1 ? "text-watch" : "text-par"}`}>{pctOver(ratio)} vs benchmark</span>
              </div>
              <div className="relative mt-2 h-3 rounded-full bg-white/10">
                <div className="h-full rounded-full" style={{ width: `${(val / max) * 100}%`, background: alert ? ALERT_FILL : OK_FILL }} />
                <div className="absolute -top-1 -bottom-1 w-0.5 rounded bg-white" style={{ left: `${(bench / max) * 100}%` }} title="Benchmark" />
              </div>
              <div className="mt-1 flex justify-between text-xs text-muted tabular-nums">
                <span><b className="text-ink">{fmtPerM2(p.key, val)}</b> {p.perM2Unit}</span>
                <span>benchmark {fmtPerM2(p.key, bench)} {p.perM2Unit}</span>
              </div>
              <div className="text-[11px] text-muted tabular-nums">{p.key === "water" ? `${formatInt(s.total.water)} m³` : `${formatInt(s.total[p.key] / 1000)} MWh`} in total</div>
            </div>
          );
        })}
        <p className="text-xs text-muted">White mark = the best-practice benchmark hospital for this kind of section.</p>
      </div>
    </Card>
  );
}

/** Heating per m² for every section, against the best-practice benchmark: the main heating figure. */
function HeatingPerM2({ secs, selected, onSelect }: { secs: SectionView[]; selected: string; onSelect: (c: string) => void }) {
  const max = Math.max(...secs.map((s) => Math.max(s.perM2.heat, s.bench.heat))) * 1.08;
  const sorted = [...secs].sort((a, b) => b.ratio.heat - a.ratio.heat);
  return (
    <Card title="Heating per m² against the benchmark hospital" subtitle="kWh per m² of floor area over 12 months, highest gap first. White mark = best practice for that kind of section.">
      <ul className="space-y-2">
        {sorted.map((s) => (
          <li key={s.code}>
            <button type="button" onClick={() => onSelect(s.code)} aria-pressed={selected === s.code}
              className={`grid w-full grid-cols-[minmax(0,11rem)_minmax(0,1fr)_7rem] items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/5 ${selected === s.code ? "bg-brand-500/15" : ""}`}>
              <span className="truncate">{s.name}</span>
              <span className="relative h-3 rounded-full bg-white/10">
                <span className="block h-full rounded-full" style={{ width: `${(s.perM2.heat / max) * 100}%`, background: s.alert.heat ? ALERT_FILL : OK_FILL }} />
                <span className="absolute -top-1 -bottom-1 w-0.5 rounded bg-white" style={{ left: `${(s.bench.heat / max) * 100}%` }} />
              </span>
              <span className="text-right text-xs tabular-nums"><b className="text-ink">{formatInt(s.perM2.heat)}</b> <span className="text-muted">vs {formatInt(s.bench.heat)}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** All sections, all three parameters per m², with the gap to the benchmark. */
function SectionTable({ secs, selected, onSelect }: { secs: SectionView[]; selected: string; onSelect: (c: string) => void }) {
  const { floors } = floorPlan(secs);
  const order = floors.flatMap((f) => f.codes.map((c) => ({ code: c, floor: f.label.replace(" · management", "") })));
  return (
    <Card title="Every section" subtitle="Use per m² of floor area over 12 months, and the difference to the benchmark. Red = more than 20% above it.">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="text-left text-xs text-muted">
            <tr>
              <th scope="col" className="pb-2 pr-3 font-medium">Section</th>
              <th scope="col" className="pb-2 pr-3 font-medium">Floor</th>
              <th scope="col" className="pb-2 pr-3 text-right font-medium">Area</th>
              {PARAMS.map((p) => <th key={p.key} scope="col" className="pb-2 pl-3 text-right font-medium">{p.label} <span className="font-normal">({p.perM2Unit})</span></th>)}
            </tr>
          </thead>
          <tbody>
            {order.map(({ code, floor }) => {
              const s = secs.find((x) => x.code === code)!;
              const on = selected === code;
              return (
                <tr key={code} onClick={() => onSelect(code)} className={`cursor-pointer border-t border-line ${on ? "bg-brand-500/15" : ""}`}>
                  <th scope="row" className="py-2 pr-3 text-left font-medium">
                    <button type="button" aria-pressed={on} className="flex items-center gap-2 text-left hover:underline" onClick={(e) => { e.stopPropagation(); onSelect(code); }}>
                      <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.anyAlert ? ALERT_FILL : OK_FILL }} />{s.name}
                    </button>
                  </th>
                  <td className="py-2 pr-3 text-muted">{floor}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{formatInt(s.area)} m²</td>
                  {PARAMS.map((p) => (
                    <td key={p.key} className="py-2 pl-3 text-right tabular-nums">
                      {fmtPerM2(p.key, s.perM2[p.key])}{" "}
                      <span className={`text-xs ${s.alert[p.key] ? "font-semibold text-gap" : s.ratio[p.key] > 1 ? "text-watch" : "text-par"}`}>{pctOver(s.ratio[p.key])}</span>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
