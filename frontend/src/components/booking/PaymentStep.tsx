"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Banknote, ShieldCheck, Smartphone } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { get, type Trip } from "@/lib/api";
import type { PaymentOptions } from "@/lib/payments";
import { placeLabel } from "@/lib/places";
import { localizeDigits } from "@/lib/format";
import { formatDate, formatTime } from "@/lib/datetime";
import { bookingButton, FormError, Panel } from "@/components/shared/form";
import { cn } from "@/lib/utils";

export type Method = "CASH" | "KHALTI";

/** Last step of a passenger's booking: check the details and choose one of the two payment methods. */
export function PaymentStep({
  trip,
  seats,
  name,
  phone,
  pending,
  error,
  onBack,
  onPay,
}: {
  trip: Trip;
  seats: string[];
  name: string;
  phone: string;
  pending: boolean;
  error: string | null;
  onBack: () => void;
  onPay: (method: Method) => void;
}) {
  const { t, language } = useTranslation();
  const C = t.checkout;
  const n = (v: string | number) => localizeDigits(v, language);
  const rs = (v: number) => `${t.common.rs} ${n(v.toLocaleString("en-US"))}`;
  const { data: options, error: optionsError, refetch } = useQuery({ queryKey: ["payment-options"], queryFn: () => get<PaymentOptions>("/payments/options") });
  const [choice, setChoice] = useState<Method | null>(null);

  const methods = [
    { id: "KHALTI" as const, title: C.khalti, text: C.khaltiText, Icon: Smartphone, enabled: options?.khalti },
    { id: "CASH" as const, title: C.cash, text: C.cashText, Icon: Banknote, enabled: options?.cash },
  ].filter(m => m.enabled);
  const method = methods.find((m) => m.id === choice)?.id ?? methods[0]?.id ?? null;
  const total = trip.fare * seats.length;
  const hold = options?.cashHoldMinutes ?? 0;
  const rows: [string, string][] = [
    [C.route, `${placeLabel(trip.route.origin, t, true)} → ${placeLabel(trip.route.destination, t, true)}`],
    [C.date, formatDate(trip.departureAt)],
    [C.departure, formatTime(trip.departureAt)],
    [C.vehicle, trip.vehicle.plateNumber],
    [t.booking.seats, n(seats.join(", "))],
    [C.passenger, name],
    [t.auth.phone, phone],
    [C.perSeat, rs(trip.fare)],
  ];

  return (
    <div className="mx-auto flex w-full max-w-[920px] flex-col gap-5">
      <button type="button" onClick={onBack} disabled={pending} className="flex w-fit cursor-pointer items-center gap-1.5 text-base font-semibold text-primary">
        <ArrowLeft className="size-4" aria-hidden="true" /> {C.back}
      </button>
      <h1 className="m-0 text-2xl font-extrabold text-heading sm:text-3xl">{C.title}</h1>

      <div className="grid gap-5 md:grid-cols-[1fr_1.1fr]">
        <Panel className="h-fit">
          <h2 className="mt-0 mb-4 text-lg font-bold text-heading">{C.summary}</h2>
          <dl className="m-0 flex flex-col gap-2.5">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 text-base">
                <dt className="text-subtle">{label}</dt>
                <dd className="m-0 min-w-0 text-right font-semibold break-words text-heading">{value}</dd>
              </div>
            ))}
            <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-line pt-3.5">
              <dt className="text-lg font-bold text-heading">{t.booking.total}</dt>
              <dd className="m-0 text-2xl font-extrabold text-primary">{rs(total)}</dd>
            </div>
          </dl>
        </Panel>

        <Panel className="flex h-fit flex-col gap-4">
          <h2 className="m-0 text-lg font-bold text-heading">{C.choose}</h2>
          <div role="radiogroup" aria-label={C.choose} className="flex flex-col gap-3">
            {!options && !optionsError && <p role="status">{t.common.loading}</p>}
            {options && !method && <p role="alert">{C.unavailable}</p>}
            {methods.map(({ id, title, text, Icon }) => (
              <label
                key={id}
                className={cn(
                  "flex items-center gap-3.5 rounded-xl border-2 p-4 transition-colors has-focus-visible:ring-3 has-focus-visible:ring-primary/30",
                  method === id ? "border-primary bg-tint" : "border-line",
                  "cursor-pointer hover:border-primary",
                )}
              >
                <input type="radio" name="method" value={id} checked={method === id} disabled={pending} onChange={() => setChoice(id)} className="size-5 shrink-0 accent-primary" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-base font-bold text-heading">{title}</span>
                  <span className="text-base text-subtle">{text}</span>
                </span>
                <Icon className="size-6 shrink-0 text-primary" aria-hidden="true" />
              </label>
            ))}
          </div>

          {method === "CASH" && hold > 0 && <p className="m-0 text-base text-body">{C.cashHold(n(hold))}</p>}
          {method === "KHALTI" && (
            <p className="m-0 flex gap-2 text-base text-body">
              <ShieldCheck className="mt-1 size-4 shrink-0 text-primary" aria-hidden="true" /> {C.khaltiNote}
            </p>
          )}
          {method === "KHALTI" && options?.sandbox && <p className="m-0 rounded-lg bg-help px-3 py-2 text-base font-semibold text-body">{C.sandbox}</p>}
          <FormError message={error ?? (optionsError ? t.common.error : null)} />
          {optionsError && <button type="button" className="min-h-11 font-bold text-primary" onClick={() => refetch()}>{t.search.retry}</button>}
          <button type="button" disabled={!method || pending} onClick={() => method && onPay(method)} className={bookingButton}>
            {pending ? (method === "KHALTI" ? C.opening : t.common.loading) : method === "KHALTI" ? C.payNow(rs(total)) : C.confirmCash}
          </button>
        </Panel>
      </div>
    </div>
  );
}
