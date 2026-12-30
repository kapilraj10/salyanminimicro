"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, Search } from "lucide-react";
import { useTranslation } from "@/store/language-store";
import { placeLabel } from "@/lib/places";
import { nepalDay } from "@/lib/travel-date";
import { TravelDays, useToday } from "@/components/shared/TravelDays";
import { Call } from "@/components/shared/TravelShell";
import { useRouteLabels, useRoutes } from "./use-routes";

export function SearchForm() {
  const { t, language } = useTranslation(),
    router = useRouter();
  const { data: routes = [], isLoading, isError } = useRoutes();
  const places = [...new Set(routes.flatMap((r) => [r.origin, r.destination]))];
  const [pair, setPair] = useState({ from: "", to: "" });
  const [choice, setChoice] = useState("");
  const today = useToday();
  const date = today && choice >= today ? choice : (today ?? "");
  const route = routes.find(
    (r) => r.origin === pair.from && r.destination === pair.to,
  );
  const { fare, duration } = useRouteLabels();
  function city(key: "from" | "to") {
    const other = pair[key === "from" ? "to" : "from"];
    return (
      <label className="travel-field">
        {t.search[key]}
        <select
          disabled={!places.length}
          required
          id={key}
          name={key}
          value={pair[key]}
          aria-label={t.search[key]}
          onChange={(e) => setPair({ ...pair, [key]: e.target.value })}
        >
          <option value="">{t.search.choose}</option>
          {places
            .filter((p) => p !== other)
            .map((p) => (
              <option key={p} value={p}>
                {placeLabel(p, t)}
              </option>
            ))}
        </select>
      </label>
    );
  }
  return (
    <form
      className="travel-width"
      id="search"
      aria-label={t.search.label}
      onSubmit={(e) => {
        e.preventDefault();
        if (pair.from && pair.to && pair.from !== pair.to)
          router.push(
            "/search?" +
              new URLSearchParams({
                ...pair,
                date: date >= nepalDay() ? date : nepalDay(),
              }),
          );
      }}
    >
      <div className="travel-search">
        <div className="travel-cities">
          {city("from")}
          <button
            type="button"
            className="travel-swap"
            aria-label={t.search.swap}
            onClick={() => setPair({ from: pair.to, to: pair.from })}
          >
            <ArrowLeftRight aria-hidden />
          </button>
          {city("to")}
        </div>
        <TravelDays today={today} date={date} onChange={setChoice} />
        <button
          type="submit"
          disabled={!places.length || !date}
          className="travel-primary"
        >
          <Search aria-hidden />
          {t.search.submit}
        </button>
        <div role="status">
          {isLoading ? (
            t.common.loading
          ) : isError ? (
            <>
              {t.common.error} <Call />
            </>
          ) : !routes.length ? (
            <>
              {t.routes.empty} <Call />
            </>
          ) : !pair.from || !pair.to ? t.search.differentPlaces : null}
          {routes.length > 0 &&
            pair.from &&
            pair.to &&
            (route ? (
              <>
                {placeLabel(pair.from, t, true)} →{" "}
                {placeLabel(pair.to, t, true)} ·{" "}
                {language === "en" ? "from " : ""}
                {fare(route)}
                {language === "ne" ? " देखि" : ""}, {duration(route)}
              </>
            ) : (
              <>
                {t.routes.missing} <Call />
              </>
            ))}
        </div>
      </div>
    </form>
  );
}
