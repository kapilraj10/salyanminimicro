import { SeatMap } from "@/components/shared/SeatMap";
import { banks, type SeatLayout as Layout } from "@/lib/seats";

/** Seats left and right of the walkway, e.g. "1 + 2". */
export function seatLayoutName(layout: Layout) {
  const row = layout.rows.find((r) => r.aisle !== null) ?? layout.rows[0];
  return row ? banks(row).filter((bank) => bank.length).map((bank) => bank.length).join(" + ") : "";
}

export function SeatLayout({ layout, className }: { layout: Layout; className?: string }) {
  return <div className={className}><SeatMap layout={layout} /></div>;
}
