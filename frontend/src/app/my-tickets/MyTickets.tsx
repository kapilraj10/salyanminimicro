"use client";

import { ticketSeats } from "@/lib/seats";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { ArrowRight } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { errorMessage, get, post, type Booking } from "@/lib/api";
import { placeLabel } from "@/lib/places";
import { statusPath } from "@/lib/payments";
import { localizeDigits } from "@/lib/format";
import { formatDateTime } from "@/lib/datetime";
import { FormError, Panel } from "@/components/shared/form";
import { RequireAuth } from "@/components/shared/RequireAuth";
import { cn } from "@/lib/utils";

export function MyTickets() {
  return (
    <RequireAuth>
      <TicketList />
    </RequireAuth>
  );
}

function TicketList() {
  const { t, language } = useTranslation();
  const qc = useQueryClient();
  const n = (v: string | number) => localizeDigits(v, language);
  const { data, isLoading, error } = useQuery({ queryKey: ["my-bookings"], queryFn: () => get<Booking[]>("/bookings/me") });

  const cancel = useMutation({
    mutationFn: (id: string) => post<Booking>(`/bookings/${id}/cancel`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["my-bookings"] }),
  });

  return (
    <div className="flex flex-col gap-5">
      <h1 className="m-0 text-2xl font-extrabold text-heading sm:text-3xl">{t.tickets.title}</h1>
      {isLoading && <p className="text-subtle">{t.common.loading}</p>}
      <FormError message={error ? errorMessage(error) : cancel.error ? errorMessage(cancel.error) : null} />
      {data?.length === 0 && <Panel><p className="m-0 text-subtle">{t.tickets.none}</p></Panel>}

      <div className="grid gap-4 md:grid-cols-2">
        {data?.map((b) => {
          const cancelled = b.status === "CANCELLED";
          const unfinished = b.status === "PENDING";
          const upcoming = new Date(b.trip.departureAt) > new Date();
          return (
            <Panel key={b.id} className={cn("flex gap-4", cancelled && "opacity-60")}>
              <div className="flex flex-1 flex-col gap-1.5">
                <span className="flex items-center gap-1.5 text-lg font-bold text-heading">
                  {placeLabel(b.trip.route.origin, t, true)} <ArrowRight className="size-4 text-primary" aria-hidden="true" />{" "}
                  {placeLabel(b.trip.route.destination, t, true)}
                </span>
                <span className="text-body">{formatDateTime(b.trip.departureAt)}</span>
                <span className="text-base text-subtle">
                  {t.vehicles.types[b.trip.vehicle.type] || b.trip.vehicle.type} · {b.trip.vehicle.plateNumber}
                </span>
                <span className="text-base text-body">
                  {b.passengerName} · {t.booking.seats}: {n(ticketSeats(b.seats))}
                </span>
                <span className="font-extrabold text-primary">{t.common.rs} {n(b.totalAmount)}</span>
                <span className={cn("w-fit rounded-full px-2.5 py-0.5 text-base font-bold", cancelled ? "bg-help text-destructive" : "bg-tint text-primary")}>
                  {t.tickets.status[b.status]}
                </span>
                {!unfinished && !(cancelled && b.paymentStatus === "UNPAID") && (
                  <span className="text-base font-semibold text-body">
                    {[t.checkout.payment[b.paymentStatus], b.paymentMethod === "KHALTI" ? t.checkout.khalti : b.paymentMethod === "CASH" ? t.checkout.cash : null].filter(Boolean).join(" · ")}
                  </span>
                )}
                {cancelled && b.paymentStatus === "PAID" && <span className="text-base text-body">{t.checkout.refundDue}</span>}
                {unfinished && <Link href={statusPath(b.id)} className="w-fit text-base font-bold text-primary underline">{t.checkout.finish}</Link>}
                {b.status === "CONFIRMED" && <Link href={`/my-tickets/print?id=${b.id}`} className="w-fit text-base font-semibold text-primary underline">{t.checkout.viewTicket}</Link>}
                {!cancelled && upcoming && (
                  <button
                    type="button"
                    disabled={cancel.isPending}
                    onClick={() => confirm(t.tickets.cancelConfirm) && cancel.mutate(b.id)}
                    className="mt-1 w-fit cursor-pointer text-base font-semibold text-destructive underline"
                  >
                    {t.tickets.cancel}
                  </button>
                )}
              </div>
              {!unfinished && (
                <div className="flex flex-col items-center gap-1.5">
                  <QRCodeSVG value={b.ticketCode} size={96} />
                  <span className="font-mono text-xs font-bold text-heading">{b.ticketCode}</span>
                </div>
              )}
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
