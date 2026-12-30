import { useQuery } from "@tanstack/react-query";
import { get, type Route } from "@/lib/api";
import { localizeDigits } from "@/lib/format";
import { useTranslation } from "@/store/language-store";

export function useRoutes() {
  return useQuery({
    queryKey: ["routes"],
    queryFn: () => get<Route[]>("/routes"),
  });
}

export function isSalyan(place: string) {
  return /^salyan(?:\s*\(.*\))?$/i.test(place.trim());
}

export function useRouteLabels() {
  const { t, language } = useTranslation();
  const n = (value: number) =>
    localizeDigits(value.toLocaleString("en-US"), language);
  return {
    fare: (r: Route) => t.common.rs + " " + n(r.baseFare),
    duration: (r: Route) => {
      const h = Math.floor(r.durationMinutes / 60),
        m = r.durationMinutes % 60;
      return [
        h && n(h) + " " + t.routes.hour,
        m && n(m) + " " + t.routes.minute,
      ]
        .filter(Boolean)
        .join(" ");
    },
    distance: (km: number) => n(km) + " " + t.routes.km,
  };
}
