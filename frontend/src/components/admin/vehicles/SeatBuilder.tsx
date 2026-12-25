"use client";

import { useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Hash, Plus, Trash2, Wand2 } from "lucide-react";
import { Button, IconButton } from "@/components/admin/ui/button";
import { Field, Input, Select, Switch } from "@/components/admin/ui/form";
import { SeatMap, type CellPosition } from "@/components/shared/SeatMap";
import { cn } from "@/lib/utils";
import { useAdminT } from "@/lib/admin/i18n";
import { banks, capacityOf, type SeatLayout } from "@/lib/seats";
import {
  addRow, cellAt, conductorPosition, frontPassengers, generateLayout, moveCell, moveRow, problemsOf, removeCell, removeRow,
  renumber, setAisle, setBank, setCell, setConductor, setFrontPassengers, setKind, type CellKind, type Problem, type Shape,
} from "@/lib/seat-builder";

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

export function useProblemText() {
  const { t: { seatBuilder: B } } = useAdminT();
  return (p: Problem) => (p.kind === "duplicate" ? B.duplicate(p.label) : p.kind === "emptyRow" ? B.emptyRow(p.row) : B[p.kind]);
}

/** Vehicle seat configuration with a live preview. Changes stay local until the vehicle is saved. */
export function SeatBuilder({ layout, onChange }: { layout: SeatLayout; onChange: (layout: SeatLayout) => void }) {
  const { t: { seatBuilder: B } } = useAdminT();
  const problemText = useProblemText();
  const [picked, setPicked] = useState<CellPosition | null>(null);
  const [shape, setShape] = useState<Shape>(() => {
    const [left, right] = banks(layout.rows.find((r) => r.aisle !== null) ?? layout.rows[0]);
    const rear = layout.rows.length > 1 && layout.rows.at(-1)!.aisle === null ? layout.rows.at(-1)!.seats.length : 0;
    return {
      driverSide: layout.driverSide, front: frontPassengers(layout), rows: layout.rows.length - (rear ? 1 : 0),
      left: left.length, right: right.length, rear,
    };
  });
  const problems = problemsOf(layout);
  /** Structural changes shift positions, so the picked seat no longer applies. */
  const restructure = (next: SeatLayout) => { setPicked(null); onChange(next); };
  const cell = picked ? cellAt(layout, picked) : undefined;
  const count = (id: keyof Shape, label: string, from: number, to: number) => (
    <Field label={label} htmlFor={`sb-${id}`}>
      <Select id={`sb-${id}`} value={shape[id]} onChange={(e) => setShape({ ...shape, [id]: Number(e.target.value) })}>
        {range(from, to).map((n) => <option key={n}>{n}</option>)}
      </Select>
    </Field>
  );

  return (
    <section aria-labelledby="sb-title" className="flex flex-col gap-5 rounded-xl border border-stroke p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="sb-title" className="m-0 text-sm font-bold text-ink-1">{B.title}</h3>
        <p className="m-0 rounded-md bg-brand-soft px-2.5 py-1 text-[13px] font-bold text-brand" aria-live="polite">
          {B.capacity(capacityOf(layout))}
        </p>
      </div>

      <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-5">
          <details className="rounded-lg border border-stroke bg-canvas p-3">
            <summary className="cursor-pointer text-[13px] font-semibold text-ink-1">{B.quick}</summary>
            <p className="mt-2 mb-3 text-xs text-ink-3">{B.quickHint}</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {count("front", B.front, 0, 2)}
              {count("rows", B.rows, 1, 15)}
              {count("left", B.left, 1, 3)}
              {count("right", B.right, 0, 3)}
              {count("rear", B.rear, 0, 6)}
              <Button variant="secondary" className="self-end" onClick={() => restructure(generateLayout({ ...shape, driverSide: layout.driverSide }))}>
                <Wand2 /> {B.generate}
              </Button>
            </div>
          </details>

          <div className="grid gap-3 sm:grid-cols-3">
            <Field label={B.driverSide} htmlFor="sb-driver">
              <Select id="sb-driver" value={layout.driverSide} onChange={(e) => onChange({ ...layout, driverSide: e.target.value as "left" | "right" })}>
                <option value="right">{B.sideRight}</option>
                <option value="left">{B.sideLeft}</option>
              </Select>
            </Field>
            <Field label={B.front} htmlFor="sb-front-now">
              <Select id="sb-front-now" value={frontPassengers(layout)} onChange={(e) => restructure(setFrontPassengers(layout, Number(e.target.value)))}>
                {range(0, 2).map((n) => <option key={n}>{n}</option>)}
              </Select>
            </Field>
            <Field label={B.conductor} htmlFor="sb-conductor">
              <Select id="sb-conductor" value={conductorPosition(layout)} onChange={(e) => restructure(setConductor(layout, e.target.value))}>
                <option value="none">{B.none}</option>
                <option value="front">{B.besideDriver}</option>
                {layout.rows.flatMap((row, r) => row.seats.map((_, i) => (
                  <option key={`${r}:${i}`} value={`${r}:${i}`}>{B.position(r + 1, i + 1)}</option>
                )))}
              </Select>
            </Field>
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h4 className="m-0 text-[13px] font-semibold text-ink-2">{B.rowsTitle}</h4>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => onChange(renumber(layout))}><Hash /> {B.renumber}</Button>
                <Button variant="secondary" size="sm" disabled={layout.rows.length >= 20} onClick={() => restructure(addRow(layout))}><Plus /> {B.addRow}</Button>
              </div>
            </div>
            <ol className="m-0 flex list-none flex-col gap-2 p-0">
              {layout.rows.map((row, r) => {
                const [left, right] = banks(row);
                return (
                  <li key={r} className="flex flex-wrap items-end gap-1.5 rounded-lg border border-stroke p-2">
                    <b className="w-12 self-center text-[13px] text-ink-1">{B.row(r + 1)}</b>
                    <Compact id={`sb-l${r}`} label={B.left} value={left.length} onChange={(v) => restructure(setBank(layout, r, "left", Number(v)))}>
                      {range(1, Math.max(6 - right.length, left.length)).map((n) => <option key={n}>{n}</option>)}
                    </Compact>
                    <Compact id={`sb-r${r}`} label={B.right} value={right.length} onChange={(v) => restructure(setBank(layout, r, "right", Number(v)))}>
                      {range(0, Math.max(6 - left.length, right.length)).map((n) => <option key={n}>{n}</option>)}
                    </Compact>
                    <Compact id={`sb-a${r}`} className="w-32" label={B.walkway} value={row.aisle ?? 0} onChange={(v) => onChange(setAisle(layout, r, Number(v) || null))}>
                      <option value={0}>{B.noWalkway}</option>
                      {range(1, row.seats.length - 1).map((n) => <option key={n} value={n}>{B.afterSeat(n)}</option>)}
                    </Compact>
                    <span className="ml-auto flex">
                      <IconButton label={B.rowUp(r + 1)} disabled={r === 0} onClick={() => restructure(moveRow(layout, r, -1))}><ArrowUp /></IconButton>
                      <IconButton label={B.rowDown(r + 1)} disabled={r === layout.rows.length - 1} onClick={() => restructure(moveRow(layout, r, 1))}><ArrowDown /></IconButton>
                      <IconButton label={B.removeRow(r + 1)} disabled={layout.rows.length === 1} onClick={() => restructure(removeRow(layout, r))}><Trash2 /></IconButton>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        <div className="flex flex-col gap-3 md:sticky md:top-0">
          <p className="m-0 text-[13px] font-semibold text-ink-2">{B.preview}</p>
          <SeatMap layout={layout} onPick={setPicked} picked={picked} hideLegend />
          {picked && cell !== undefined ? (
            <div className="flex flex-col gap-3 rounded-lg border border-stroke bg-canvas p-3">
              <Field label={B.kind} htmlFor="sb-kind">
                <Select id="sb-kind" value={cell?.type ?? "empty"} onChange={(e) => {
                  const next = setKind(layout, picked, e.target.value as CellKind);
                  // Moving the conductor out of the cab shifts the seats beside the driver.
                  if (picked.row < 0) restructure(next); else onChange(next);
                }}>
                  <option value="seat">{B.passenger}</option>
                  <option value="conductor">{B.conductor}</option>
                  <option value="empty">{B.empty}</option>
                </Select>
              </Field>
              {cell?.type === "seat" && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label={B.number} htmlFor="sb-number">
                      <Input id="sb-number" type="number" min={1} max={999} value={cell.number || ""}
                        onChange={(e) => onChange(setCell(layout, picked, { ...cell, number: Number(e.target.value) }))} />
                    </Field>
                    <Field label={B.label} htmlFor="sb-label">
                      <Input id="sb-label" maxLength={6} placeholder={String(cell.number)} value={cell.label ?? ""}
                        onChange={(e) => onChange(setCell(layout, picked, { ...cell, label: e.target.value.trim() || undefined }))} />
                    </Field>
                  </div>
                  <p className="m-0 text-xs text-ink-3">{B.numberHint}</p>
                  <Switch id="sb-available" label={B.forSale} checked={!cell.blocked}
                    onChange={(on) => onChange(setCell(layout, picked, { ...cell, blocked: on ? undefined : true }))} />
                </>
              )}
              <div className="flex items-center">
                <IconButton label={B.moveLeft} disabled={picked.index === 0}
                  onClick={() => { onChange(moveCell(layout, picked, -1)); setPicked({ ...picked, index: picked.index - 1 }); }}><ArrowLeft /></IconButton>
                <IconButton label={B.moveRight} disabled={picked.index === (picked.row < 0 ? layout.front : layout.rows[picked.row].seats).length - 1}
                  onClick={() => { onChange(moveCell(layout, picked, 1)); setPicked({ ...picked, index: picked.index + 1 }); }}><ArrowRight /></IconButton>
                <Button variant="danger-ghost" size="sm" className="ml-auto" disabled={picked.row >= 0 && layout.rows.length === 1 && layout.rows[0].seats.length === 1}
                  onClick={() => restructure(removeCell(layout, picked))}><Trash2 /> {B.removeSeat}</Button>
              </div>
            </div>
          ) : (
            <p className="m-0 text-xs text-ink-3">{B.pickHint}</p>
          )}
        </div>
      </div>

      {problems.length > 0 && (
        <ul role="alert" className="m-0 flex list-none flex-col gap-1 rounded-lg bg-red-50 p-3 text-[13px] font-medium text-red-700">
          {problems.map((p, i) => <li key={i}>{problemText(p)}</li>)}
        </ul>
      )}
    </section>
  );
}

function Compact({ id, label, value, onChange, className, children }: {
  id: string; className?: string; label: string; value: number; onChange: (value: string) => void; children: React.ReactNode;
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-xs font-medium text-ink-3">
      {label}
      <Select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={cn("h-9 w-16 pr-1", className)}>{children}</Select>
    </label>
  );
}
