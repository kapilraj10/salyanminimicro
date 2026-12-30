"use client";
import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "@/store/language-store";
import { nepalDay, shortTravelDate } from "@/lib/travel-date";

// A streamed results boundary can hydrate after the footer has populated the date cache.
// Match the server placeholder until this particular consumer has hydrated.
const subscribe = () => () => {};
export function useToday() {
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const { data } = useQuery({
    queryKey: ["nepal-day"],
    queryFn: () => {
      const day = nepalDay();
      // Nepal midnight is 18:15 UTC on the previous Gregorian day.
      const next = Date.parse(day + "T18:15:00Z");
      return { day, delay: Math.max(100, next - Date.now() + 50) };
    },
    staleTime: 0,
    refetchInterval: (query) => query.state.data?.delay ?? false,
    refetchOnWindowFocus: true,
  });
  return ready ? data?.day : undefined;
}

export function TravelDays({
  today,
  date,
  onChange,
}: {
  today?: string;
  date: string;
  onChange: (day: string) => void;
}) {
  const { t, language } = useTranslation();
  const days = Array.from({ length: 5 }, (_, i) => (today ? nepalDay(i) : ""));
  const custom = !!date && !days.slice(0, 2).includes(date);
  const selected = shortTravelDate(date, language);
  return (
    <div className="travel-days">
      {days.map((day, i) => {
        const { bs, ad } = shortTravelDate(day, language);
        const relative = [t.search.today, t.search.tomorrow][i];
        return (
          <button
            key={i}
            type="button"
            disabled={!day}
            aria-pressed={!!day && date === day}
            onClick={() => onChange(day)}
          >
            {bs || "—"}
            <small>
              {relative || ad}
              {relative && <span>, {ad}</span>}
            </small>
          </button>
        );
      })}
      <label
        className={
          custom ? (days.includes(date) ? "short-choice" : "custom-choice") : ""
        }
      >
        <span>
          {t.search.other}
          <small>{t.search.pick}</small>
        </span>
        {custom && (
          <strong>
            {selected.bs}
            <small>{selected.ad}</small>
          </strong>
        )}
        <input
          id="date"
          name="date"
          type="date"
          aria-label={t.search.other}
          value={date}
          min={today}
          required
          onClick={(e) => {
            try {
              e.currentTarget.showPicker?.();
            } catch {
              /* Native fallback */
            }
          }}
          onChange={(e) => onChange(e.target.value)}
        />
      </label>
    </div>
  );
}
