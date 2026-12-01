"use client";

import { Armchair, CircleUser } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/store/language-store";

/**
 * Simple seat layout: driver at the front, then rows with an aisle.
 * Small vans (≤15 seats) use 1+2 rows; larger vehicles use 2+2.
 */
export function SeatMap({
  capacity,
  booked,
  selected,
  onToggle,
}: {
  capacity: number;
  booked: number[];
  selected: number[];
  onToggle: (seat: number) => void;
}) {
  const { t } = useTranslation();
  const left = capacity <= 15 ? 1 : 2;
  const perRow = left + 2;
  const seats = Array.from({ length: capacity }, (_, i) => i + 1);
  const rows: number[][] = [];
  for (let i = 0; i < seats.length; i += perRow) rows.push(seats.slice(i, i + perRow));
  const bookedSet = new Set(booked);

  const seatButton = (n: number) => {
    const isBooked = bookedSet.has(n);
    const isSelected = selected.includes(n);
    return (
      <button
        key={n}
        type="button"
        disabled={isBooked}
        onClick={() => onToggle(n)}
        aria-pressed={isSelected}
        aria-label={`Seat ${n}${isBooked ? " (booked)" : ""}`}
        className={cn(
          "flex size-12 cursor-pointer flex-col items-center justify-center rounded-lg border-2 text-xs font-bold transition-colors",
          isBooked && "cursor-not-allowed border-line bg-line-soft text-subtle/60",
          isSelected && "border-primary bg-primary text-white",
          !isBooked && !isSelected && "border-primary/40 bg-white text-primary hover:bg-tint",
        )}
      >
        <Armchair className="size-4" aria-hidden="true" />
        {n}
      </button>
    );
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="inline-flex flex-col gap-2.5 rounded-2xl border-2 border-line bg-surface p-4">
        <div className="flex items-center justify-between border-b border-line pb-2.5 text-base font-semibold text-subtle">
          <span>{t.booking.front}</span>
          <span className="flex items-center gap-1"><CircleUser className="size-5" aria-hidden="true" />{t.booking.driver}</span>
        </div>
        {rows.map((row, i) => (
          <div key={i} className="flex gap-2">
            <div className="flex gap-2" style={{ width: left * 56 - 8 }}>{row.slice(0, left).map(seatButton)}</div>
            <div className="w-6" aria-hidden="true" />
            <div className="flex gap-2">{row.slice(left).map(seatButton)}</div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap justify-center gap-4 text-base text-subtle">
        <Legend className="border-primary/40 bg-white" label={t.booking.available} />
        <Legend className="border-primary bg-primary" label={t.booking.selected} />
        <Legend className="border-line bg-line-soft" label={t.booking.booked} />
      </div>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cn("size-4 rounded border-2", className)} aria-hidden="true" />
      {label}
    </span>
  );
}
