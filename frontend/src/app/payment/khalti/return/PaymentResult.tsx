"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock3, RotateCcw, TriangleAlert, XCircle } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { useAuthStore } from "@/store/auth-store";
import { errorMessage } from "@/lib/api";
import { appLink, checkBooking, checkReturn, goToKhalti, type Checkout, type PaymentState } from "@/lib/payments";
import { placeLabel } from "@/lib/places";
import { localizeDigits } from "@/lib/format";
import { formatDateTime } from "@/lib/datetime";
import { bookingButton, ctaButton, FormError, Panel } from "@/components/shared/form";
import { cn } from "@/lib/utils";

const LOOK: Record<PaymentState, { Icon: typeof CheckCircle2; className: string }> = {
  PAID: { Icon: CheckCircle2, className: "text-primary" },
  WAITING: { Icon: Clock3, className: "text-[#b45309]" },
  PROCESSING: { Icon: Clock3, className: "text-[#b45309]" },
  REVIEW: { Icon: TriangleAlert, className: "text-[#b45309]" },
  REFUNDED: { Icon: RotateCcw, className: "text-subtle" },
  FAILED: { Icon: XCircle, className: "text-destructive" },
  CANCELED: { Icon: XCircle, className: "text-destructive" },
  EXPIRED: { Icon: XCircle, className: "text-destructive" },
};
const POLL_MS = 5000;
const MAX_POLLS = 36;

/**
 * Where Khalti sends the passenger back to, and where "Finish payment" in My
 * tickets leads. Shows only what the backend verified with Khalti.
 */
export function PaymentResult() {
  const params = useSearchParams();
  const pidx = params.get("pidx");
  const booking = params.get("booking");
  const { t, language } = useTranslation();
  const C = t.checkout;
  const n = (v: string | number) => localizeDigits(v, language);
  const { user, hydrated } = useAuthStore();
  const qc = useQueryClient();
  const [openError, setOpenError] = useState(false);

  // Khalti adds the payer's phone number and more to the address: keep only the reference.
  useEffect(() => {
    if (pidx && params.size > 1) window.history.replaceState(null, "", `?pidx=${encodeURIComponent(pidx)}`);
  }, [pidx, params]);

  const { data, error, isFetching, refetch } = usePayment(pidx, booking, hydrated && (!!pidx || !!user));
  const state = data?.state;

  useEffect(() => {
    if (!state) return;
    void qc.invalidateQueries({ queryKey: ["my-bookings"] });
    void qc.invalidateQueries({ queryKey: ["search"] });
  }, [state, qc]);

  if (!pidx && !booking) return <FormError message={C.missing} />;
  if (hydrated && !pidx && !user) {
    return (
      <Panel className="mx-auto w-full max-w-[520px] text-center">
        <Link href={`/login?next=${encodeURIComponent(`/payment/khalti/return?booking=${booking}`)}`} className={ctaButton}>{t.nav.login}</Link>
      </Panel>
    );
  }
  if (!data) {
    return (
      <Panel className="mx-auto flex w-full max-w-[520px] flex-col gap-4 text-center">
        {error ? (
          <>
            <FormError message={errorMessage(error, t.common.error)} />
            <p className="m-0 text-body">{C.dontRepay}</p>
            <button type="button" onClick={() => void refetch()} disabled={isFetching} className={bookingButton}>{C.checkAgain}</button>
          </>
        ) : (
          <p role="status" className="m-0 text-lg font-semibold text-heading">{C.verifying}</p>
        )}
      </Panel>
    );
  }

  const { Icon, className } = LOOK[data.state];
  const [title, text] = C.states[data.state];
  const waiting = data.state === "WAITING" || data.state === "PROCESSING";
  const over = ["FAILED", "CANCELED", "EXPIRED"].includes(data.state);

  return (
    <Panel className="mx-auto flex w-full max-w-[520px] flex-col gap-5">
      <div role="status" className="flex flex-col items-center gap-2 text-center">
        <Icon className={cn("size-14", className)} aria-hidden="true" />
        <h1 className="m-0 text-2xl font-extrabold text-heading">{title}</h1>
        <p className="m-0 text-base text-body">{text}</p>
      </div>

      <dl className="m-0 flex flex-col gap-2 rounded-xl border border-line p-4 text-base">
        {[
          [C.route, `${placeLabel(data.trip.origin, t, true)} → ${placeLabel(data.trip.destination, t, true)}`],
          [C.departure, formatDateTime(data.trip.departureAt)],
          [t.booking.seats, n(data.seats.join(", "))],
          [t.booking.total, `${t.common.rs} ${n(data.amount)}`],
          [C.method, C.khalti],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between gap-4">
            <dt className="text-subtle">{label}</dt>
            <dd className="m-0 text-right font-semibold text-heading">{value}</dd>
          </div>
        ))}
      </dl>

      {data.verified === false && <FormError message={C.notVerified} />}
      {openError && <FormError message={t.common.error} />}

      <div className="flex flex-col gap-3">
        {data.client === "app" && (
          <>
            <a href={appLink(data.bookingId)} className={bookingButton}>{C.openApp}</a>
            <p className="m-0 text-center text-base text-subtle">{C.openAppHint}</p>
          </>
        )}
        {data.paymentUrl && (
          <button type="button" className={bookingButton} onClick={() => { try { goToKhalti(data.paymentUrl!); } catch { setOpenError(true); } }}>
            {C.payNow(`${t.common.rs} ${n(data.amount)}`)}
          </button>
        )}
        {data.state === "PAID" && user && <Link href={`/my-tickets/print?id=${data.bookingId}`} className={ctaButton}>{C.viewTicket}</Link>}
        {over && data.client === "web" && <Link href={`/book?trip=${data.tripId}`} className={bookingButton}>{C.tryAgain}</Link>}
        {waiting && (
          <button type="button" onClick={() => void refetch()} disabled={isFetching} className={ctaButton}>
            {isFetching ? C.verifying : C.checkAgain}
          </button>
        )}
        <Link href="/my-tickets" className="text-center text-base font-semibold text-primary">{t.booking.viewTicket}</Link>
      </div>
      {data.state === "PROCESSING" && <p className="m-0 text-center text-base text-subtle">{C.slow}</p>}
    </Panel>
  );
}

/** Re-checks by itself while the payment is unfinished, for about three minutes. */
function usePayment(pidx: string | null, booking: string | null, enabled: boolean) {
  return useQuery<Checkout>({
    queryKey: ["payment", pidx ?? booking],
    queryFn: () => (pidx ? checkReturn(pidx) : checkBooking(booking!)),
    enabled,
    staleTime: 0,
    retry: 1,
    refetchInterval: ({ state }) => {
      const open = state.data?.state === "WAITING" || state.data?.state === "PROCESSING";
      return open && state.dataUpdateCount < MAX_POLLS ? POLL_MS : false;
    },
  });
}
