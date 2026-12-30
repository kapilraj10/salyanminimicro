"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { get, type Booking } from "@/lib/api";
import { formatDateTime } from "@/lib/datetime";
import { ticketSeats } from "@/lib/seats";
import { localizeDigits } from "@/lib/format";
import { useTranslation } from "@/store/language-store";
import { useAuthStore } from "@/store/auth-store";
import { Panel, ctaButton } from "@/components/shared/form";
import { TripNotice } from "./Trips";

export function CashConfirmation({
  booking,
  onRetry,
}: {
  booking: Booking & { holdExpiresAt?: string | null };
  onRetry: () => void;
}) {
  const { t, language } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const n = (v: string) => localizeDigits(v, language);
  const deadline = booking.holdExpiresAt;
  const [due, setDue] = useState(false);
  useEffect(() => {
    if (!deadline) return;
    const timer = setTimeout(
      () => setDue(true),
      Math.max(0, Date.parse(deadline) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [deadline]);
  // Only the server can confirm a release or a counter payment.
  const { data, error, refetch } = useQuery({
    queryKey: ["my-bookings", "hold", booking.id],
    queryFn: async () =>
      (await get<Booking[]>("/bookings/me")).find((b) => b.id === booking.id) ??
      null,
    enabled: due && !!user,
    refetchInterval: (q) =>
      q.state.data?.status === "CONFIRMED" &&
      q.state.data.paymentStatus === "UNPAID"
        ? 10000
        : false,
  });
  if (!user)
    return (
      <TripNotice>
        <Link href="/login?next=/my-tickets">{t.nav.login}</Link>
      </TripNotice>
    );
  if (due && error)
    return <TripNotice retry={refetch}>{t.common.error}</TripNotice>;
  if (due && data?.status === "CANCELLED")
    return (
      <TripNotice>
        <h2>
          {data.cancelReason === "Cash was not paid in time"
            ? t.results.expired
            : t.tickets.status.CANCELLED}
        </h2>
        <button type="button" onClick={onRetry}>
          {t.routes.viewSeats}
        </button>
        <Link href="/my-tickets">{t.booking.viewTicket}</Link>
      </TripNotice>
    );
  if (due && data?.paymentStatus !== "PAID")
    return (
      <TripNotice>
        {data === null ? t.common.error : t.results.check}
        <Link href="/my-tickets">{t.booking.viewTicket}</Link>
      </TripNotice>
    );
  return (
    <Panel className="mx-auto flex max-w-[520px] flex-col items-center gap-3 text-center">
      <CheckCircle2 className="size-14 text-primary" aria-hidden />
      <h1 className="text-2xl font-extrabold">{t.booking.success}</h1>
      {!due && (
        <p>
          {t.checkout.cashDue}{" "}
          {deadline && t.results.deadline + " " + n(formatDateTime(deadline))}
        </p>
      )}
      <p>{t.tickets.code}</p>
      <p className="font-mono text-3xl font-bold">{booking.ticketCode}</p>
      <p>
        {t.booking.seats}: {n(ticketSeats(booking.seats))} · {t.common.rs}{" "}
        {n(booking.totalAmount.toLocaleString("en-US"))}
      </p>
      {user.role === "ADMIN" && (
        <Link
          href={`/admin/bookings/print?id=${booking.id}`}
          className={ctaButton}
        >
          {t.booking.print}
        </Link>
      )}
      <Link href="/my-tickets" className={ctaButton}>
        {t.booking.viewTicket}
      </Link>
    </Panel>
  );
}
