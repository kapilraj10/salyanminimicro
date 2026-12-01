"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Bus, Clock } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { errorMessage, get, type Trip } from "@/lib/api";
import { placeLabel } from "@/lib/places";
import { localizeDigits } from "@/lib/format";
import { formatDate, formatTime } from "@/lib/datetime";
import { ctaButton, FormError, Panel } from "@/components/shared/form";
import { cn } from "@/lib/utils";

export function SearchResults() {
  const { t, language } = useTranslation();
  const params = useSearchParams();
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";
  const date = params.get("date") ?? "";
  const n = (v: string | number) => localizeDigits(v, language);

  const { data: trips, isLoading, error } = useQuery({
    queryKey: ["search", from, to, date],
    queryFn: () => get<Trip[]>("/trips/search", { from, to, date }),
    enabled: !!(from && to && date),
  });

  return (
    <div className="flex flex-col gap-5">
      <Link href="/#search" className="font-semibold">{t.common.back}</Link>
      <div>
        <h1 className="m-0 flex flex-wrap items-center gap-2 text-2xl font-extrabold text-heading sm:text-3xl">
          {placeLabel(from, t, true)} <ArrowRight className="size-6 text-primary" aria-hidden="true" /> {placeLabel(to, t, true)}
        </h1>
        {date && <p className="mt-1 mb-0 text-subtle">{formatDate(`${date}T06:00:00+05:45`)}</p>}
      </div>

      {isLoading && <p className="text-subtle">{t.common.loading}</p>}
      {error && <FormError message={errorMessage(error, t.common.error)} />}
      {trips && trips.length === 0 && <Panel><p className="m-0 text-subtle">{t.results.none}</p></Panel>}

      <div className="flex flex-col gap-3.5">
        {trips?.map((trip) => {
          const full = trip.availableSeats <= 0;
          return (
            <Panel key={trip.id} className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-col gap-1">
                <span className="flex items-center gap-2 text-2xl font-extrabold text-heading">
                  <Clock className="size-5 text-primary" aria-hidden="true" />
                  {formatTime(trip.departureAt)}
                </span>
                <span className="flex items-center gap-2 text-subtle">
                  <Bus className="size-4" aria-hidden="true" />
                  {trip.vehicle.type} · {trip.vehicle.plateNumber} · {t.results.duration(n(Math.round(trip.route.durationMinutes / 6) / 10))}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-5">
                <div className="flex flex-col items-end">
                  <span className="text-xl font-extrabold text-primary">{t.common.rs} {n(trip.fare)}</span>
                  <span className={cn("text-base font-semibold", full ? "text-destructive" : "text-subtle")}>
                    {full ? t.results.full : t.results.seatsLeft(n(trip.availableSeats))}
                  </span>
                </div>
                {full ? (
                  <span className={cn(ctaButton, "pointer-events-none opacity-50")}>{t.results.full}</span>
                ) : (
                  <Link href={`/book?trip=${trip.id}`} className={ctaButton}>{t.results.select}</Link>
                )}
              </div>
            </Panel>
          );
        })}
      </div>
    </div>
  );
}
