// Pure editing operations behind the admin seat layout builder.
import { banks, capacityOf, passengerSeats, seatLabel, type SeatCell, type SeatLayout, type SeatRow } from "./seats.ts";

export type Shape = { driverSide: "left" | "right"; front: number; rows: number; left: number; right: number; rear: number };

/** Numbers 1..n from the front row to the rear, left to right. */
export function generateLayout(shape: Shape): SeatLayout {
  let number = 0;
  const take = (count: number) => Array.from({ length: count }, (): SeatCell => ({ type: "seat", number: ++number }));
  const row = (left: number, right: number): SeatRow => ({ seats: take(left + right), aisle: right ? left : null });
  return {
    driverSide: shape.driverSide,
    front: take(shape.front),
    rows: [
      ...Array.from({ length: shape.rows }, () => row(shape.left, shape.right)),
      ...(shape.rear ? [row(shape.rear, 0)] : []),
    ],
  };
}

const newSeat = (layout: SeatLayout): SeatCell => {
  const used = new Set(passengerSeats(layout).flatMap((s) => [String(s.number), seatLabel(s)]));
  let number = 1;
  while (used.has(String(number))) number++;
  return { type: "seat", number };
};

type At = { row: number; index: number };
export const cellAt = (layout: SeatLayout, at: At): SeatCell | undefined =>
  at.row < 0 ? layout.front[at.index] : layout.rows[at.row]?.seats[at.index];

/** Copies the layout, applies the change and returns the copy. */
const edit = (layout: SeatLayout, change: (copy: SeatLayout) => void) => {
  const copy = structuredClone(layout);
  change(copy);
  return copy;
};
const lineOf = (layout: SeatLayout, row: number) => (row < 0 ? layout.front : layout.rows[row].seats);

export const setCell = (layout: SeatLayout, at: At, cell: SeatCell) =>
  edit(layout, (l) => { lineOf(l, at.row)[at.index] = cell; });

export type CellKind = "seat" | "conductor" | "empty";
export function setKind(layout: SeatLayout, at: At, kind: CellKind) {
  if (kind === "empty") return setCell(layout, at, null);
  if (kind === "seat") return setCell(layout, at, newSeat(layout));
  return setCell(withoutConductor(layout), at, { type: "conductor" });
}

/** The old conductor position becomes a passenger seat again. */
function withoutConductor(layout: SeatLayout) {
  return edit(layout, (l) => {
    l.front = l.front.filter((c) => c?.type !== "conductor");
    for (const row of l.rows) row.seats = row.seats.map((c) => (c?.type === "conductor" ? newSeat(l) : c));
  });
}
/** "none", "front", or "row:index". */
export function conductorPosition(layout: SeatLayout) {
  if (layout.front.some((c) => c?.type === "conductor")) return "front";
  const row = layout.rows.findIndex((r) => r.seats.some((c) => c?.type === "conductor"));
  return row < 0 ? "none" : `${row}:${layout.rows[row].seats.findIndex((c) => c?.type === "conductor")}`;
}
export function setConductor(layout: SeatLayout, position: string) {
  const base = withoutConductor(layout);
  if (position === "none") return base;
  // Beside the driver the conductor sits by the door, furthest from the driver.
  if (position === "front") {
    return edit(base, (l) => { l.front[l.driverSide === "right" ? "unshift" : "push"]({ type: "conductor" }); });
  }
  const [row, index] = position.split(":").map(Number);
  return setCell(base, { row, index }, { type: "conductor" });
}

export const frontPassengers = (layout: SeatLayout) => layout.front.filter((c) => c?.type === "seat").length;
export function setFrontPassengers(layout: SeatLayout, count: number) {
  return edit(layout, (l) => {
    l.front = l.front.filter(Boolean);
    while (frontPassengers(l) < count) l.front.push(newSeat(l));
    while (frontPassengers(l) > count) l.front.splice(l.front.findLastIndex((c) => c?.type === "seat"), 1);
  });
}

/** Resizes one side of a row. New seats join next to the walkway on the left, at the window on the right. */
export function setBank(layout: SeatLayout, row: number, side: "left" | "right", count: number) {
  return edit(layout, (l) => {
    const target = l.rows[row];
    const [left, right] = banks(target);
    const bank = side === "left" ? left : right;
    bank.length = Math.min(bank.length, count);
    target.seats = [...left, ...right];
    while (bank.length < count) {
      const seat = newSeat(l);
      bank.push(seat);
      target.seats = [...left, ...right];
    }
    target.aisle = left.length && right.length ? left.length : null;
  });
}
export const setAisle = (layout: SeatLayout, row: number, aisle: number | null) => edit(layout, (l) => { l.rows[row].aisle = aisle; });

export function addRow(layout: SeatLayout) {
  return edit(layout, (l) => {
    // Repeat the shape of the last row that has a walkway.
    const like = l.rows.findLast((r) => r.aisle !== null) ?? l.rows.at(-1);
    const row: SeatRow = { seats: [], aisle: like?.aisle ?? null };
    l.rows.push(row);
    for (let i = 0; i < (like?.seats.length ?? 3); i++) row.seats.push(newSeat(l));
  });
}
export const removeRow = (layout: SeatLayout, row: number) => edit(layout, (l) => { l.rows.splice(row, 1); });
const swap = (list: unknown[], a: number, b: number) => { [list[a], list[b]] = [list[b], list[a]]; };
export const moveRow = (layout: SeatLayout, row: number, by: -1 | 1) => edit(layout, (l) => swap(l.rows, row, row + by));
export const moveCell = (layout: SeatLayout, at: At, by: -1 | 1) => edit(layout, (l) => swap(lineOf(l, at.row), at.index, at.index + by));
export function removeCell(layout: SeatLayout, at: At) {
  if (at.row < 0) return edit(layout, (l) => { l.front.splice(at.index, 1); });
  if (layout.rows[at.row].seats.length === 1) return removeRow(layout, at.row);
  return edit(layout, (l) => {
    const row = l.rows[at.row];
    row.seats.splice(at.index, 1);
    if (row.aisle !== null && at.index < row.aisle) row.aisle--;
    if (row.aisle === 0 || row.aisle === row.seats.length) row.aisle = null;
  });
}
/** Numbers every passenger seat 1..n from front to rear and clears custom labels. */
export const renumber = (layout: SeatLayout) =>
  edit(layout, (l) => passengerSeats(l).forEach((seat, i) => { seat.number = i + 1; delete seat.label; }));

/** Mirrors the checks the API enforces, so problems show before saving. */
export type Problem = { kind: "duplicate"; label: string } | { kind: "emptyRow"; row: number } | { kind: "noSeats" | "tooManySeats" | "frontFull" | "invalidNumber" };
export function problemsOf(layout: SeatLayout): Problem[] {
  const problems: Problem[] = [];
  const seats = passengerSeats(layout);
  const seen = new Set<string>();
  const numbers = new Set<number>();
  for (const seat of seats) {
    const label = seatLabel(seat);
    if (seen.has(label.toLowerCase()) || numbers.has(seat.number)) problems.push({ kind: "duplicate", label });
    seen.add(label.toLowerCase());
    numbers.add(seat.number);
  }
  if (seats.some((s) => !Number.isInteger(s.number) || s.number < 1 || s.number > 999)) problems.push({ kind: "invalidNumber" });
  layout.rows.forEach((row, i) => { if (!row.seats.some(Boolean)) problems.push({ kind: "emptyRow", row: i + 1 }); });
  if (!layout.rows.length || !capacityOf(layout)) problems.push({ kind: "noSeats" });
  if (seats.length > 60) problems.push({ kind: "tooManySeats" });
  if (frontPassengers(layout) > 2 || layout.front.length > 3) problems.push({ kind: "frontFull" });
  return problems;
}
