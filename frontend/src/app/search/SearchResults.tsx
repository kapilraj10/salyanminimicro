"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { get, type Trip } from "@/lib/api";
import { useTranslation } from "@/store/language-store";
import { useRouteLabels, useRoutes } from "@/components/home/use-routes";
import { Call } from "@/components/shared/TravelShell";
import { BookingForm } from "../book/BookTrip";
import {
  JourneyHeader,
  TripList,
  TripNotice,
  searchUrl,
} from "@/components/booking/Trips";

export function SearchResults() {
  const params = useSearchParams();
  const from = params.get("from") ?? "",
    to = params.get("to") ?? "",
    date = params.get("date") ?? "";
  return (
    <DayResults
      key={searchUrl(from, to, date)}
      from={from}
      to={to}
      date={date}
    />
  );
}

function DayResults({
  from,
  to,
  date,
}: {
  from: string;
  to: string;
  date: string;
}) {
  const { t } = useTranslation();
  const [active, open] = useState("");
  const valid = !!(
    from &&
    to &&
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    Number.isFinite(Date.parse(date))
  );
  const {
    data: trips,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["search", from, to, date],
    queryFn: () => get<Trip[]>("/trips/search", { from, to, date }),
    enabled: valid,
    staleTime: 0,
  });
  const { data: routes } = useRoutes();
  const { duration } = useRouteLabels();
  const route =
    trips?.[0]?.route ??
    routes?.find((r) => r.origin === from && r.destination === to);
  if (!valid)
    return (
      <TripNotice>
        <Link href="/#search">{t.search.label}</Link>
      </TripNotice>
    );
  const next = new Date(Date.parse(date) + 86400000).toISOString().slice(0, 10);
  return (
    <>
      <JourneyHeader
        from={from}
        to={to}
        date={date}
        duration={route && duration(route)}
      />
      <div className="travel-width trip-body">
        {active ? (
          <BookingForm key={active} tripId={active} trips={trips} open={open} />
        ) : isLoading ? (
          <TripNotice>{t.common.loading}</TripNotice>
        ) : error ? (
          <TripNotice retry={refetch}>{t.common.error}</TripNotice>
        ) : !trips?.length ? (
          <TripNotice>
            <h2>{t.results.none}</h2>
            <Link href={searchUrl(from, to, next)}>{t.results.next}</Link>
            <Call />
          </TripNotice>
        ) : (
          <TripList trips={trips} open={open} />
        )}
      </div>
    </>
  );
}
