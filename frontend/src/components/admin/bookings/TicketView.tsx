import { ticketSeats } from "@/lib/seats";
import { QRCodeSVG } from "qrcode.react";
import { Bus } from "lucide-react";
import type { Booking } from "@/lib/api";
import { fmtDate, fmtTime, formatRs, routeLabel } from "@/lib/admin/format";

/** Printable ticket. Plain markup so it prints cleanly. */
export function TicketView({ booking, company }: { booking: Booking; company: string }) {
  const b = booking;
  const rows: [string, string][] = [
    ["Passenger", b.passengerName],
    ["Phone", b.passengerPhone],
    ["Route", routeLabel(b.trip.route)],
    ["Date", fmtDate(b.trip.departureAt)],
    ["Departure", fmtTime(b.trip.departureAt)],
    ["Vehicle", b.trip.vehicle.plateNumber],
    ["Seat(s)", ticketSeats(b.seats)],
    ["Amount", formatRs(b.totalAmount)],
    ["Payment", [b.paymentStatus, b.paymentMethod === "KHALTI" ? "Khalti" : b.paymentMethod === "CASH" ? "Cash" : b.paymentMethod].filter(Boolean).join(" · ")],
    ...(b.paymentRef ? [[b.paymentMethod === "KHALTI" ? "Khalti ref" : "Receipt", b.paymentRef] as [string, string]] : []),
  ];
  return (
    <div className="mx-auto w-full max-w-[560px] overflow-hidden rounded-xl border border-stroke bg-white text-ink-1 print:max-w-none print:rounded-none print:border-ink-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-brand px-5 py-4 text-white print:bg-white print:text-ink-1">
        <Bus className="size-6" aria-hidden="true" />
        <div className="min-w-[120px] flex-1 leading-tight">
          <p className="m-0 font-bold">{company}</p>
          <p className="m-0 text-xs opacity-80">Vehicle ticket</p>
        </div>
        <span className="ml-auto rounded-md bg-white/15 px-2 py-1 text-xs font-bold print:border print:border-ink-1">{b.status}</span>
      </div>
      <div className="flex flex-col gap-5 p-5 sm:flex-row">
        <dl className="m-0 grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-3">{k}</dt>
              <dd className="m-0 min-w-0 font-semibold break-words">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="flex flex-col items-center gap-1.5 self-center">
          <QRCodeSVG value={b.ticketCode} size={112} />
          <span className="font-mono text-sm font-bold tracking-wider">{b.ticketCode}</span>
        </div>
      </div>
      <p className="m-0 border-t border-dashed border-stroke px-5 py-3 text-xs text-ink-3">
        Please arrive 15 minutes before departure and show this ticket (or its QR code) when boarding.
      </p>
    </div>
  );
}
