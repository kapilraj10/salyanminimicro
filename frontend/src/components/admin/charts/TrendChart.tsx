"use client";

import { useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { cn } from "@/lib/utils";

/**
 * Single-series trend chart (one measure → one axis; never dual-axis).
 * Brand teal marks, recessive hairline grid, crosshair/hover tooltip,
 * and a table view toggle for accessibility.
 */
type Row = Record<string, string | number>;

export function TrendChart({
  data,
  xKey,
  yKey,
  kind = "area",
  seriesLabel,
  formatX,
  formatY,
  formatYAxis,
  height = 240,
  tableLabels,
}: {
  data: Row[];
  xKey: string;
  yKey: string;
  kind?: "area" | "bar";
  seriesLabel: string;
  formatX: (v: string) => string;
  formatY: (v: number) => string;
  formatYAxis?: (v: number) => string;
  height?: number;
  tableLabels: { show: string; hide: string; x: string };
}) {
  const [showTable, setShowTable] = useState(false);
  const COLOR = "#2a7f8f";
  const axis = { stroke: "#7b898e", fontSize: 11, tickLine: false, axisLine: false } as const;

  const tooltip = (
    <Tooltip
      cursor={kind === "area" ? { stroke: "#9fb0b5", strokeWidth: 1 } : { fill: "#164e5b", fillOpacity: 0.06 }}
      content={({ active, payload, label }) =>
        active && payload?.length ? (
          <div className="rounded-lg border border-stroke bg-white px-3 py-2 text-xs shadow-md">
            <p className="m-0 mb-1 font-semibold text-ink-1">{formatX(String(label))}</p>
            <p className="m-0 flex items-center gap-1.5 text-ink-2">
              <span className="size-2 rounded-full" style={{ background: COLOR }} aria-hidden="true" />
              {seriesLabel}: <span className="font-semibold text-ink-1 tabular-nums">{formatY(Number(payload[0].value))}</span>
            </p>
          </div>
        ) : null
      }
    />
  );

  return (
    <div>
      <div style={{ height }} className="w-full px-2">
        <ResponsiveContainer width="100%" height="100%">
          {kind === "area" ? (
            <AreaChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id={`fill-${yKey}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COLOR} stopOpacity={0.18} />
                  <stop offset="100%" stopColor={COLOR} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="#eef1f2" />
              <XAxis dataKey={xKey} tickFormatter={formatX} minTickGap={24} {...axis} />
              <YAxis allowDecimals={false} width={40} tickFormatter={formatYAxis ?? ((v: number) => String(v))} {...axis} />
              {tooltip}
              <Area
                type="monotone"
                dataKey={yKey}
                name={seriesLabel}
                stroke={COLOR}
                strokeWidth={2}
                fill={`url(#fill-${yKey})`}
                activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }}
              />
            </AreaChart>
          ) : (
            <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barCategoryGap="22%">
              <CartesianGrid vertical={false} stroke="#eef1f2" />
              <XAxis dataKey={xKey} tickFormatter={formatX} minTickGap={24} {...axis} />
              <YAxis allowDecimals={false} width={44} tickFormatter={formatYAxis ?? ((v: number) => String(v))} {...axis} />
              {tooltip}
              <Bar dataKey={yKey} name={seriesLabel} fill={COLOR} radius={[4, 4, 0, 0]} maxBarSize={24} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
      <div className="px-5 pb-3">
        <button type="button" onClick={() => setShowTable((v) => !v)} className="cursor-pointer text-xs font-semibold text-brand hover:underline">
          {showTable ? tableLabels.hide : tableLabels.show}
        </button>
        {showTable && (
          <div className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-stroke">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-canvas text-ink-3">
                <tr>
                  <th className="px-3 py-1.5 text-left font-semibold">{tableLabels.x}</th>
                  <th className="px-3 py-1.5 text-right font-semibold">{seriesLabel}</th>
                </tr>
              </thead>
              <tbody>
                {data.map((d) => (
                  <tr key={String(d[xKey])} className={cn("border-t border-stroke-soft")}>
                    <td className="px-3 py-1.5 text-ink-2">{formatX(String(d[xKey]))}</td>
                    <td className="px-3 py-1.5 text-right text-ink-1 tabular-nums">{formatY(Number(d[yKey]))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/** Labelled meter rows: label + value + share bar. Identity is carried by the label/icon, not colour. */
export function MeterList({
  rows,
  total,
}: {
  rows: { key: string; label: React.ReactNode; value: number; barClass: string; display?: string }[];
  total: number;
}) {
  return (
    <ul className="m-0 flex list-none flex-col gap-3.5 p-0">
      {rows.map((r) => {
        const pct = total ? Math.round((r.value / total) * 100) : 0;
        return (
          <li key={r.key} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <span className="text-ink-2">{r.label}</span>
              <span className="font-semibold text-ink-1 tabular-nums">
                {r.display ?? r.value} <span className="font-normal text-ink-3">· {pct}%</span>
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-stroke-soft" role="presentation">
              <div className={cn("h-full rounded-full", r.barClass)} style={{ width: `${pct}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
