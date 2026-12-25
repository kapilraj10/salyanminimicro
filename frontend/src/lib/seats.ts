// Shared by the website and the mobile app. Each ships independently, so
// tests/seats.mjs checks that both copies are identical. Layouts come from the API.

/** `number` identifies the seat on bookings; `label` only changes what is shown. */
export type PassengerSeat = { type: "seat"; number: number; label?: string; blocked?: boolean };
/** null keeps an empty position so the other seats stay in place. */
export type SeatCell = PassengerSeat | { type: "conductor" } | null;
/** The walkway follows `aisle` positions; null is a continuous bench. */
export type SeatRow = { seats: SeatCell[]; aisle: number | null };
export type SeatLayout = { driverSide: "left" | "right"; front: SeatCell[]; rows: SeatRow[] };

export const states = {
  available: { color: "#15803D", mark: "○" },
  booked: { color: "#DC2626", mark: "×" },
  selected: { color: "#2563EB", mark: "✓" },
  reserved: { color: "#D97706", mark: "◷" },
  packed: { color: "#7C3AED", mark: "■" },
  unavailable: { color: "#64748B", mark: "−" },
};
/** Driver and conductor seats. */
export const crewColor = "#334155";
export type Status = keyof typeof states;

/** Occupancy of one trip as returned by the API. */
export type SeatOccupancy = {
  bookedSeats?: number[];
  reservedSeats?: number[];
  packedSeats?: number[];
  unavailableSeats?: number[];
};
export type SeatProps = SeatOccupancy & {
  layout: SeatLayout;
  selected?: number[];
  onToggle?: (seat: number) => void;
};

export const seatLabel = (seat: PassengerSeat) => seat.label ?? String(seat.number);

export const passengerSeats = (layout: SeatLayout) =>
  [...layout.front, ...layout.rows.flatMap((row) => row.seats)].filter((cell): cell is PassengerSeat => cell?.type === "seat");

/** Seats that can be sold: crew and blocked seats are excluded. */
export const capacityOf = (layout: SeatLayout) => passengerSeats(layout).filter((seat) => !seat.blocked).length;

export function statusOf(seat: PassengerSeat, trip: Omit<SeatProps, "layout" | "onToggle">): Status {
  const id = seat.number;
  if (trip.bookedSeats?.includes(id)) return "booked";
  if (seat.blocked || trip.unavailableSeats?.includes(id)) return "unavailable";
  if (trip.packedSeats?.includes(id)) return "packed";
  if (trip.reservedSeats?.includes(id)) return "reserved";
  return trip.selected?.includes(id) ? "selected" : "available";
}

export function counts(props: SeatProps) {
  const totals = { available: 0, booked: 0, selected: 0, reserved: 0, packed: 0, unavailable: 0 };
  for (const seat of passengerSeats(props.layout)) totals[statusOf(seat, props)]++;
  return totals;
}

/** Keeps only the chosen seats that can still be booked. */
export function stillFree(chosen: number[], layout: SeatLayout, trip: SeatOccupancy) {
  const free = new Set(passengerSeats(layout).filter((seat) => statusOf(seat, trip) === "available").map((seat) => seat.number));
  return chosen.filter((id) => free.has(id));
}

/** Labels for seat numbers, e.g. the current selection. */
export function labelsFor(numbers: number[], layout: SeatLayout) {
  const labels = new Map(passengerSeats(layout).map((seat) => [seat.number, seatLabel(seat)]));
  return numbers.map((id) => labels.get(id) ?? String(id));
}

/** Seats as printed on a ticket. */
export const ticketSeats = (seats: { seatNumber: number; seatLabel?: string | null }[]) =>
  seats.map((seat) => seat.seatLabel ?? String(seat.seatNumber)).join(", ") || "—";

/** Splits a row at its walkway. */
export const banks = (row: SeatRow): [SeatCell[], SeatCell[]] =>
  row.aisle === null ? [row.seats, []] : [row.seats.slice(0, row.aisle), row.seats.slice(row.aisle)];

export const SEAT_GAP = 6;
export const AISLE = 26;
/** Space every row needs: a number of seats plus fixed pixels for gaps and walkway. */
export function rowShapes(layout: SeatLayout) {
  const shape = (seats: number, aisle: boolean) => ({ seats, fixed: SEAT_GAP * (seats - 1) + (aisle ? AISLE : 0) });
  return [
    // The cab: the driver and whoever sits beside them.
    shape(layout.front.length + 1, layout.front.length > 0),
    ...layout.rows.map((row) => shape(row.seats.length, row.aisle !== null)),
  ];
}
/** One seat width for the whole vehicle: the widest row fits, and no seat grows past `max`. */
export const seatWidth = (layout: SeatLayout, available: number, max = 52) =>
  Math.floor(Math.max(24, Math.min(max, ...rowShapes(layout).map((row) => (available - row.fixed) / row.seats))));
/** Width of the widest row at the given seat width. */
export const cabinWidth = (layout: SeatLayout, seat: number) =>
  Math.max(...rowShapes(layout).map((row) => row.seats * seat + row.fixed));
