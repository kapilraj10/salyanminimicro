import { z } from "zod";

/**
 * Seat layouts, front to rear and left to right as seen from above.
 * `number` is the permanent seat identifier stored on bookings; `label` only
 * changes what people read. Driver and conductor are never numbered.
 */
const seat = z.object({
  type: z.literal("seat"),
  number: z.number().int().min(1).max(999),
  label: z.string().trim().max(6, "Seat labels can have at most 6 characters").optional(),
  blocked: z.boolean().optional(),
});
const cell = z.discriminatedUnion("type", [seat, z.object({ type: z.literal("conductor") })]).nullable();

export const seatLayoutSchema = z
  .object({
    driverSide: z.enum(["left", "right"]),
    /** Seats beside the driver. */
    front: z.array(cell).max(3),
    rows: z
      .array(
        z.object({
          seats: z.array(cell).min(1, "A row needs at least one seat").max(6, "A row can have at most 6 positions"),
          /** The walkway follows this many positions; null is a continuous bench. */
          aisle: z.number().int().min(1).nullable(),
        }),
      )
      .min(1, "Add at least one passenger row")
      .max(20, "At most 20 rows"),
  })
  .transform((layout) => {
    // Drop redundant fields so equal layouts compare equal.
    const tidy = (c: z.infer<typeof cell>) =>
      c?.type === "seat"
        ? {
            type: c.type,
            number: c.number,
            ...(c.label && c.label !== String(c.number) ? { label: c.label } : {}),
            ...(c.blocked ? { blocked: true } : {}),
          }
        : c;
    return {
      driverSide: layout.driverSide,
      front: layout.front.map(tidy),
      rows: layout.rows.map((r) => ({ seats: r.seats.map(tidy), aisle: r.aisle })),
    };
  })
  .superRefine((layout, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const cells = [...layout.front, ...layout.rows.flatMap((r) => r.seats)];
    const seats = passengerSeats(layout);
    if (layout.front.filter((c) => c?.type === "seat").length > 2) fail("At most 2 passenger seats fit beside the driver");
    if (cells.filter((c) => c?.type === "conductor").length > 1) fail("Only one conductor seat is allowed");
    layout.rows.forEach((row, i) => {
      if (!row.seats.some(Boolean)) fail(`Row ${i + 1} has no seats`);
      if (row.aisle !== null && row.aisle >= row.seats.length) fail(`The walkway in row ${i + 1} must be between two seats`);
    });
    const numbers = new Set<number>();
    const labels = new Set<string>();
    for (const s of seats) {
      if (numbers.has(s.number)) fail(`Seat number ${s.number} is used more than once`);
      const label = labelOf(s).toLowerCase();
      if (!numbers.has(s.number) && labels.has(label)) fail(`Seat label "${labelOf(s)}" is used more than once`);
      numbers.add(s.number);
      labels.add(label);
    }
    const capacity = sellableSeats(layout).length;
    if (capacity < 1) fail("At least one passenger seat must be available");
    if (seats.length > 60) fail("At most 60 passenger seats");
  });

export type SeatCell = { type: "seat"; number: number; label?: string; blocked?: boolean } | { type: "conductor" } | null;
export type PassengerSeat = Extract<SeatCell, { type: "seat" }>;
export type SeatLayout = { driverSide: "left" | "right"; front: SeatCell[]; rows: { seats: SeatCell[]; aisle: number | null }[] };

export const labelOf = (s: PassengerSeat) => s.label ?? String(s.number);
export const passengerSeats = (layout: SeatLayout) =>
  [...layout.front, ...layout.rows.flatMap((r) => r.seats)].filter((c): c is PassengerSeat => c?.type === "seat");
/** Seats that may be sold: everything except crew and blocked seats. */
export const sellableSeats = (layout: SeatLayout) => passengerSeats(layout).filter((s) => !s.blocked);

/**
 * Layout used before vehicles had their own: numbered seats 1..capacity, 1+2
 * abreast up to 15 seats and 2+2 above. Existing vehicles start from this so
 * every seat already sold keeps its number and position.
 */
export function presetLayout(capacity: number): SeatLayout {
  const width = capacity <= 15 ? 3 : 4;
  return {
    driverSide: "right",
    front: [],
    rows: Array.from({ length: Math.ceil(capacity / width) }, (_, row) => ({
      seats: Array.from({ length: width }, (_, col): SeatCell => {
        const number = row * width + col + 1;
        return number <= capacity ? { type: "seat", number } : null;
      }),
      aisle: width - 2,
    })),
  };
}

/** Occupied seats that a layout can no longer honour (gone, blocked or relabelled). */
export function layoutConflicts(occupied: { seatNumber: number; label: string }[], layout: SeatLayout) {
  const labels = new Map(sellableSeats(layout).map((s) => [s.number, labelOf(s)]));
  return occupied.filter((o) => labels.get(o.seatNumber) !== o.label).map((o) => o.label);
}
