import { SeatMap } from "@/components/shared/SeatMap";
import { layoutFor } from "@/lib/seats";

export function seatLayoutName(capacity: number) {
  return layoutFor(capacity).rows[0]?.filter(bank => bank.length).map(bank => bank.length).join(" + ") ?? "";
}

export function SeatLayout({ capacity, booked = [], className }: { capacity: number; booked?: number[]; className?: string }) {
  return <div className={className}><SeatMap capacity={capacity} booked={booked} selected={[]} /></div>;
}
