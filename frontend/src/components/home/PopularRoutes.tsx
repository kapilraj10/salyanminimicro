"use client";

import Link from "next/link";
import { format } from "date-fns";
import { ArrowRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "@/store/language-store";
import { get, type Route } from "@/lib/api";
import { localizeDigits } from "@/lib/format";
import { placeLabel } from "@/lib/places";

export function PopularRoutes() {
  const { t, language } = useTranslation();
  const { data: routes, isLoading, isError } = useQuery({ queryKey: ["routes"], queryFn: () => get<Route[]>("/routes") });
  const n = (v: string | number) => localizeDigits(v, language);

  return (
    <section id="routes" className="mx-auto flex max-w-[1200px] scroll-mt-32 flex-col gap-6 px-4 pt-[72px] pb-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="m-0 text-[28px] font-extrabold text-heading sm:text-[32px]">{t.routes.title}</h2>
          <p className="mt-1 mb-0 text-[17px] text-subtle">{t.routes.subtitle}</p>
        </div>
      </div>

      {isLoading && <p className="text-subtle">{t.common.loading}</p>}
      {isError && <p className="text-subtle">{t.common.error}</p>}

      <div className="grid grid-cols-[repeat(auto-fit,minmax(250px,1fr))] gap-[18px]">
        {routes?.map((r) => (
          <Link
            key={r.id}
            href={`/search?from=${r.origin}&to=${r.destination}&date=${format(new Date(), "yyyy-MM-dd")}`}
            className="flex flex-col gap-3.5 rounded-2xl border border-line bg-white p-5 text-ink no-underline transition-shadow hover:text-ink hover:shadow-md"
          >
            <div className="flex items-center gap-2.5 text-[19px] font-bold">
              <span>{placeLabel(r.origin, t, true)}</span>
              <ArrowRight className="size-5 text-primary" aria-hidden="true" />
              <span>{placeLabel(r.destination, t, true)}</span>
            </div>
            <div className="flex gap-4 text-[15px] text-subtle">
              <span>{t.routes.time} {t.results.duration(n(Math.round(r.durationMinutes / 6) / 10))}</span>
              {r._count && <span>{t.routes.dailyTrips(n(r._count.trips))}</span>}
            </div>
            <div className="flex items-center justify-between border-t border-line-soft pt-3">
              <span className="text-xl font-extrabold text-primary">{t.common.rs} {n(r.baseFare)}</span>
              <span className="text-[15px] font-bold text-cta">{t.routes.viewSeats}</span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
