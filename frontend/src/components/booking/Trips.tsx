"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ChevronUp } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { type Trip } from "@/lib/api";
import { formatTime } from "@/lib/datetime";
import { localizeDigits } from "@/lib/format";
import { placeLabel } from "@/lib/places";
import { TravelDays, useToday } from "@/components/shared/TravelDays";
import { Call } from "@/components/shared/TravelShell";

export function searchUrl(from: string, to: string, date: string) {
  return "/search?" + new URLSearchParams({ from, to, date });
}

export function JourneyHeader({
  from,
  to,
  date,
  duration,
  back = "/",
}: {
  from: string;
  to: string;
  date: string;
  duration?: string;
  back?: string;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const today = useToday();
  return (
    <div className="journey-heading">
      <header>
        <div className="travel-width">
          <Link href={back} aria-label={t.common.back}>
            <ArrowLeft aria-hidden />
          </Link>
          <div>
            <h1>
              {placeLabel(from, t, true)} → {placeLabel(to, t, true)}
            </h1>
            {duration && <p>{duration}</p>}
          </div>
          <Link href="/#search">{t.results.change}</Link>
        </div>
      </header>
      <div className="travel-width">
        <TravelDays
          today={today}
          date={date}
          onChange={(day) => {
            if (day && today && day >= today && date !== day)
              router.replace(searchUrl(from, to, day));
          }}
        />
      </div>
    </div>
  );
}

export function TripNotice({
  children,
  retry,
}: {
  children: React.ReactNode;
  retry?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section className="trip-notice" role={retry ? "alert" : "status"}>
      {children}
      {retry && (
        <>
          <button type="button" onClick={retry}>
            {t.search.retry}
          </button>
          <Call />
        </>
      )}
    </section>
  );
}

export function TripList({
  trips,
  active,
  open,
  children,
}: {
  trips: Trip[];
  active?: Trip;
  open?: (id: string) => void;
  children?: React.ReactNode;
}) {
  const { t, language } = useTranslation();
  const n = (v: string | number) => localizeDigits(v, language);
  return (
    <div className="trip-list">
      {trips.map((item) => {
        const expanded = item.id === active?.id;
        const trip = expanded ? active : item;
        const v = trip.vehicle;
        const sold = trip.availableSeats <= 0;
        return (
          <section className="trip-card" data-open={expanded} key={trip.id}>
            <div className="trip-info">
              <time dateTime={trip.departureAt}>
                {n(formatTime(trip.departureAt).toUpperCase())}
              </time>
              <div>
                <h2>{v.name || t.vehicles.types[v.type] || v.type}</h2>
                <p>
                  {t.vehicles.seatsCount(n(v.seatCapacity))}
                  {v.isAC != null &&
                    " · " + (v.isAC ? t.vehicles.ac : t.vehicles.nonAc)}{" "}
                  ·{" "}
                  {sold
                    ? t.results.soldOut
                    : t.results.seatsLeft(n(trip.availableSeats))}
                </p>
              </div>
              <strong>
                {t.common.rs} {n(trip.fare.toLocaleString("en-US"))}
              </strong>
              {open && (!sold || expanded) && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-label={
                    (expanded ? t.results.close : t.routes.viewSeats) +
                    " · " +
                    formatTime(trip.departureAt)
                  }
                  onClick={() => open(expanded ? "" : trip.id)}
                >
                  {expanded ? <ChevronUp aria-hidden /> : t.routes.viewSeats}
                </button>
              )}
            </div>
            {expanded && children}
          </section>
        );
      })}
    </div>
  );
}
