"use client";

import { ticketSeats } from "@/lib/seats";
import { useState } from "react";
import Link from "next/link";
import { Ban, CheckCircle2, Printer, Ticket, Wallet } from "lucide-react";
import { useAdminMutation, api, useBooking } from "@/lib/admin/queries";
import { useAdminT } from "@/lib/admin/i18n";
import { bookingDisplayStatus, fmtDateTime, formatRs, routeLabel } from "@/lib/admin/format";
import type { Booking, PaymentMethod } from "@/lib/api";
import { errorMessage } from "@/lib/api";
import { ConfirmDialog, Modal } from "@/components/admin/ui/dialogs";
import { Button, buttonClass } from "@/components/admin/ui/button";
import { StatusBadge } from "@/components/admin/ui/badge";
import { Field, Input, Select, Textarea } from "@/components/admin/ui/form";
import { BlockSkeleton, ErrorState } from "@/components/admin/ui/states";

const METHODS: PaymentMethod[] = ["CASH", "ESEWA", "FONEPAY", "CONNECTIPS", "BANK"];

export function CancelBookingDialog({ booking, onClose }: { booking: Booking | null; onClose: () => void }) {
  const { t } = useAdminT();
  const [reason, setReason] = useState("");
  const cancel = useAdminMutation(api.cancelBooking, {
    success: t.bookings.cancelled,
    invalidate: [["admin", "bookings"], ["admin", "booking"], ["admin", "trips"], ["admin", "payments"]],
    onSuccess: () => {
      setReason("");
      onClose();
    },
  });
  return (
    <ConfirmDialog
      open={!!booking}
      onOpenChange={(o) => !o && onClose()}
      title={t.bookings.cancelTitle}
      description={booking ? `${booking.ticketCode} · ${booking.passengerName} · ${t.bookings.cancelBody}` : undefined}
      confirmLabel={t.bookings.cancelBooking}
      cancelLabel={t.bookings.keep}
      pending={cancel.isPending}
      onConfirm={() => booking && cancel.mutate({ id: booking.id, reason: reason.trim() || undefined })}
    >
      <Field label={t.bookings.reason} htmlFor="cancel-reason" optional={t.common.optional}>
        <Textarea
          id="cancel-reason"
          value={reason}
          maxLength={300}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t.bookings.reasonPlaceholder}
          className="min-h-20"
        />
      </Field>
    </ConfirmDialog>
  );
}

function PaymentPanel({ booking }: { booking: Booking }) {
  const { t } = useAdminT();
  const [method, setMethod] = useState<PaymentMethod>("CASH");
  const [reference, setReference] = useState("");
  const setPayment = useAdminMutation(api.setPayment, {
    success: t.bookings.paymentSaved,
    invalidate: [["admin", "bookings"], ["admin", "booking"], ["admin", "payments"]],
  });
  const busy = setPayment.isPending;

  // Only a check with Khalti can change these; see the Payments page.
  if (booking.paymentMethod === "KHALTI") {
    return (
      <p className="m-0 text-[13px] text-ink-2">
        {t.payments.khaltiManaged}{" "}
        <Link href={`/admin/payments?q=${encodeURIComponent(booking.ticketCode)}`} className="font-semibold text-brand">{t.payments.title}</Link>
      </p>
    );
  }
  if (booking.paymentStatus === "PAID") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => setPayment.mutate({ id: booking.id, status: "REFUNDED" })}>
          {t.bookings.markRefunded}
        </Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => setPayment.mutate({ id: booking.id, status: "UNPAID" })}>
          {t.bookings.markUnpaid}
        </Button>
      </div>
    );
  }
  if (booking.status === "CANCELLED" || booking.paymentStatus === "REFUNDED") return null;
  return (
    <form
      className="grid gap-3 sm:grid-cols-[160px_1fr_auto] sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        setPayment.mutate({ id: booking.id, status: "PAID", method, reference: reference.trim() || undefined });
      }}
    >
      <Field label={t.bookings.method} htmlFor="pay-method">
        <Select id="pay-method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
          {METHODS.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </Select>
      </Field>
      <Field label={t.bookings.reference} htmlFor="pay-ref" optional={t.common.optional}>
        <Input id="pay-ref" value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
      </Field>
      <Button type="submit" disabled={busy}>
        <Wallet /> {busy ? t.common.saving : t.bookings.recordPayment}
      </Button>
    </form>
  );
}

export function BookingDetailDialog({ id, onClose, onCancel }: { id: string | null; onClose: () => void; onCancel: (b: Booking) => void }) {
  const { t } = useAdminT();
  const { data: b, isLoading, error, refetch } = useBooking(id);
  const st = b ? bookingDisplayStatus(b) : null;

  const history = b
    ? [
        { label: t.bookings.created, at: b.createdAt, Icon: Ticket, note: b.user ? `${t.bookings.bookedBy}: ${b.user.name} (${b.user.phone})` : undefined },
        ...(b.paidAt ? [{ label: t.bookings.paidAt, at: b.paidAt, Icon: Wallet, note: [b.paymentMethod, b.paymentRef].filter(Boolean).join(" · ") }] : []),
        ...(b.cancelledAt ? [{ label: t.bookings.cancelledAt, at: b.cancelledAt, Icon: Ban, note: b.cancelReason ?? undefined }] : []),
      ].sort((x, y) => x.at.localeCompare(y.at))
    : [];

  return (
    <Modal
      open={!!id}
      onOpenChange={(o) => !o && onClose()}
      title={t.bookings.detailsTitle}
      description={b?.ticketCode}
      size="lg"
      footer={
        b && (
          <>
            {b.status !== "CANCELLED" && (
              <Button variant="danger-ghost" className="mr-auto" onClick={() => onCancel(b)}>
                <Ban /> {t.bookings.cancelBooking}
              </Button>
            )}
            {b.status !== "PENDING" && <Link href={`/admin/bookings/print?id=${b.id}`} className={buttonClass("secondary")}>
              <Printer /> {t.bookings.printTicket}
            </Link>}
            <Button onClick={onClose}>{t.common.close}</Button>
          </>
        )
      }
    >
      {isLoading && <BlockSkeleton className="h-64" />}
      {error && <ErrorState title={t.common.errorTitle} message={errorMessage(error)} onRetry={() => void refetch()} retryLabel={t.common.retry} />}
      {b && st && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={st} label={t.status[st]} />
            <StatusBadge status={b.paymentStatus} label={t.status[b.paymentStatus]} />
            <span className="ml-auto text-lg font-bold text-ink-1 tabular-nums">{formatRs(b.totalAmount)}</span>
          </div>

          <dl className="m-0 grid gap-x-6 gap-y-3 rounded-lg border border-stroke bg-canvas/50 p-4 text-sm sm:grid-cols-2">
            {[
              [t.bookings.passenger, `${b.passengerName} · ${b.passengerPhone}`],
              [t.bookings.route, routeLabel(b.trip.route)],
              [t.bookings.travel, fmtDateTime(b.trip.departureAt)],
              [t.bookings.vehicle, `${b.trip.vehicle.plateNumber}${b.trip.vehicle.driverName ? ` · ${b.trip.vehicle.driverName}` : ""}`],
              [t.bookings.seats, ticketSeats(b.seats)],
              [t.bookings.payment, [t.status[b.paymentStatus], b.paymentMethod, b.paymentRef].filter(Boolean).join(" · ")],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs font-medium text-ink-3">{k}</dt>
                <dd className="m-0 mt-0.5 font-medium text-ink-1">{v}</dd>
              </div>
            ))}
          </dl>

          <section>
            <h3 className="m-0 mb-2 text-sm font-semibold text-ink-1">{t.bookings.payment}</h3>
            <PaymentPanel booking={b} />
            {b.paymentStatus === "PAID" && (
              <p className="m-0 mt-2 flex items-center gap-1.5 text-xs text-emerald-700">
                <CheckCircle2 className="size-3.5" /> {t.status.PAID} · {b.paymentMethod} {b.paymentRef ? `· ${b.paymentRef}` : ""}
              </p>
            )}
          </section>

          <section>
            <h3 className="m-0 mb-3 text-sm font-semibold text-ink-1">{t.bookings.history}</h3>
            <ol className="m-0 flex list-none flex-col gap-0 border-l border-stroke p-0 pl-5">
              {history.map((h) => (
                <li key={h.label + h.at} className="relative pb-4 last:pb-0">
                  <span className="absolute top-0 -left-[33px] flex size-6 items-center justify-center rounded-full border border-stroke bg-white text-ink-3">
                    <h.Icon className="size-3.5" aria-hidden="true" />
                  </span>
                  <p className="m-0 text-[13px] font-semibold text-ink-1">
                    {h.label} <span className="font-normal text-ink-3">· {fmtDateTime(h.at)}</span>
                  </p>
                  {h.note && <p className="m-0 mt-0.5 text-xs text-ink-3">{h.note}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </Modal>
  );
}
