// Each application ships independently. tests/seats.mjs checks both copies.
// Left and right banks, front to rear. null preserves an empty position.
type Bank = (number | null)[];
type Row = [Bank, Bank];
type Plan = {
  // Omitted until the numbered seats to the driver's left are confirmed.
  front?: [number] | [number, number];
  // An empty right bank means a continuous bench without an aisle.
  rows: Row[];
};

const plans: Partial<Record<number, Plan>> = {
  11: { rows: [[[1],[2,3]], [[4],[5,6]], [[7],[8,9]], [[10],[11,null]]] },
  13: { rows: [[[1],[2,3]], [[4],[5,6]], [[7],[8,9]], [[10],[11,12]], [[13],[null,null]]] },
  15: { rows: [[[1],[2,3]], [[4],[5,6]], [[7],[8,9]], [[10],[11,12]], [[13],[14,15]]] },
  16: { rows: [[[1,2],[3,4]], [[5,6],[7,8]], [[9,10],[11,12]], [[13,14],[15,16]]] },
  18: { rows: [[[1,2],[3,4]], [[5,6],[7,8]], [[9,10],[11,12]], [[13,14],[15,16]], [[17,18],[null,null]]] },
  25: { rows: [
    [[1,2],[3,4]], [[5,6],[7,8]], [[9,10],[11,12]], [[13,14],[15,16]],
    [[17,18],[19,20]], [[21,22],[23,24]], [[25,null],[null,null]],
  ] },
};

// Keep the legacy passenger mapping for capacities without a dedicated plan.
export function layoutFor(capacity: number): Plan {
  const plan = plans[capacity];
  if (plan) return plan;
  const width = capacity <= 15 ? 3 : 4;
  const rows = Array.from({ length: Math.ceil(capacity / width) }, (_, row): Row => {
    const seats = Array.from({ length: width }, (_, col) => {
      const id = row * width + col + 1;
      return id <= capacity ? id : null;
    });
    return [seats.slice(0, -2), seats.slice(-2)];
  });
  return { rows };
}

export const states = {
  available: { color: "#16A34A", mark: "○" },
  booked: { color: "#DC2626", mark: "×" },
  selected: { color: "#2563EB", mark: "✓" },
  reserved: { color: "#D97706", mark: "◷" },
  blocked: { color: "#64748B", mark: "−" },
};
export type Status = keyof typeof states;
export type SeatProps = {
  capacity: number;
  booked: number[];
  selected: number[];
  reserved?: number[];
  blocked?: number[];
  onToggle?: (seat: number) => void;
};

export function statusOf(id: number, seats: SeatProps): Status {
  if (seats.booked.includes(id)) return "booked";
  if (seats.blocked?.includes(id)) return "blocked";
  if (seats.reserved?.includes(id)) return "reserved";
  return seats.selected.includes(id) ? "selected" : "available";
}

export function counts(seats: SeatProps) {
  const totals = { available: 0, booked: 0, selected: 0, reserved: 0, blocked: 0 };
  for (let id = 1; id <= seats.capacity; id++) totals[statusOf(id, seats)]++;
  return totals;
}
