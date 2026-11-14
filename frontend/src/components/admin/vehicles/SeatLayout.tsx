import { CircleUser } from "lucide-react";
import { cn } from "@/lib/utils";

/** Same layout rule as the customer seat map: ≤15 seats → 1+2 rows, otherwise 2+2. */
export function seatLayoutName(capacity: number) {
  return capacity <= 15 ? "1 + 2" : "2 + 2";
}

export function SeatLayout({ capacity, booked = [], className }: { capacity: number; booked?: number[]; className?: string }) {
  const left = capacity <= 15 ? 1 : 2;
  const perRow = left + 2;
  const seats = Array.from({ length: capacity }, (_, i) => i + 1);
  const rows: number[][] = [];
  for (let i = 0; i < seats.length; i += perRow) rows.push(seats.slice(i, i + perRow));
  const seat = (n: number) => (
    <span
      key={n}
      className={cn(
        "flex size-7 items-center justify-center rounded-md border text-[10px] font-semibold",
        booked.includes(n) ? "border-brand bg-brand text-white" : "border-stroke bg-white text-ink-2",
      )}
    >
      {n}
    </span>
  );
  return (
    <div className={cn("inline-flex flex-col gap-1.5 rounded-xl border border-stroke bg-canvas p-3", className)} aria-label={`Seat layout ${seatLayoutName(capacity)}, ${capacity} seats`}>
      <div className="mb-1 flex justify-end border-b border-stroke pb-1.5 text-ink-3">
        <CircleUser className="size-4" aria-hidden="true" />
      </div>
      {rows.map((row, i) => (
        <div key={i} className="flex gap-1.5">
          <div className="flex gap-1.5" style={{ width: left * 34 - 6 }}>{row.slice(0, left).map(seat)}</div>
          <div className="w-3" aria-hidden="true" />
          <div className="flex gap-1.5">{row.slice(left).map(seat)}</div>
        </div>
      ))}
    </div>
  );
}
