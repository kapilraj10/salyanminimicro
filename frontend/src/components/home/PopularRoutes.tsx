"use client";
import { type CSSProperties, useState } from "react";
import Link from "next/link";
import { Phone } from "lucide-react";
import { placeLabel } from "@/lib/places";
import { CONTACT } from "@/lib/constants";
import { useTranslation } from "@/store/language-store";
import { useToday } from "@/components/shared/TravelDays";
import { Call } from "@/components/shared/TravelShell";
import { isSalyan, useRoutes, useRouteLabels } from "./use-routes";

export function PopularRoutes() {
  const { t } = useTranslation();
  const [inbound, setInbound] = useState(false);
  const { data: routes = [], isLoading, isError, refetch } = useRoutes();
  const today = useToday();
  const { fare, duration, distance } = useRouteLabels();
  const visible = routes
    .filter((r) => isSalyan(inbound ? r.destination : r.origin))
    .sort((a, b) => a.durationMinutes - b.durationMinutes);
  const max = Math.max(1, ...routes.map((r) => r.durationMinutes));
  return (
    <section className="travel-width travel-section" id="routes">
      <div className="route-heading">
        <div>
          <h2>{t.routes.title}</h2>
          <p>{t.routes.subtitle}</p>
        </div>
        <div className="direction">
          {[t.routes.outbound, t.routes.inbound].map((text, i) => (
            <button
              key={text}
              aria-pressed={inbound === !!i}
              onClick={() => setInbound(!!i)}
            >
              {text}
            </button>
          ))}
        </div>
      </div>
      <div className="route-list">
        {isLoading ? (
          <p role="status">{t.common.loading}</p>
        ) : isError ? (
          <div role="alert">
            {t.common.error}{" "}
            <button onClick={() => refetch()}>{t.search.retry}</button> <Call />
          </div>
        ) : !visible.length ? (
          <div role="status">
            {t.routes.empty} <Call />
          </div>
        ) : (
          visible.map((r) => {
            const place = placeLabel(
              inbound ? r.origin : r.destination,
              t,
              true,
            );
            const online = (r._count?.trips ?? 0) > 0;
            return (
              <article className="fare-row" key={r.id}>
                <div
                  className="road-track"
                  aria-hidden
                  style={
                    { "--length": r.durationMinutes / max } as CSSProperties
                  }
                >
                  <div />
                </div>
                <div className="route-place">
                  <h3>{place}</h3>
                  {duration(r)}
                  {r.distanceKm != null && ", " + distance(r.distanceKm)}
                </div>
                <strong>{fare(r)}</strong>
                <div className="route-actions">
                  {online && today && (
                    <Link
                      prefetch={false}
                      href={
                        "/search?" +
                        new URLSearchParams({
                          from: r.origin,
                          to: r.destination,
                          date: today,
                        })
                      }
                    >
                      {t.routes.viewSeats}
                    </Link>
                  )}
                  <a
                    aria-label={
                      (online ? t.nav.call : t.routes.call) + " · " + place
                    }
                    href={CONTACT.phoneHref}
                  >
                    <Phone size={18} aria-hidden />
                    {!online && t.routes.call}
                  </a>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
