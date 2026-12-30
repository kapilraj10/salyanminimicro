import { localizeDigits } from "./format";
import NepaliDate from "nepali-date-converter";
import type { Language } from "./i18n/translations";

export const nepalDay = (offset = 0) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + offset * 86400000));

export function travelDate(day: string, language: Language) {
  if (!day) return "";
  const date = new Date(day + "T12:00:00");
  if (!Number.isFinite(+date)) return "";
  const ad = date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  try {
    const bs = new NepaliDate(date).format(
      "DD MMMM YYYY",
      language === "ne" ? "np" : "en",
    );
    return language === "ne" ? bs + " · " + ad : ad + " · " + bs + " BS";
  } catch {
    return ad;
  }
}

export function shortTravelDate(day: string, language: Language) {
  if (!day) return { bs: "", ad: "" };
  const date = new Date(day + "T12:00:00");
  const ad = localizeDigits(
    date.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    }),
    language,
  );
  try {
    return {
      bs: new NepaliDate(date).format(
        "D MMMM",
        language === "ne" ? "np" : "en",
      ),
      ad,
    };
  } catch {
    return { bs: ad, ad: String(date.getFullYear()) };
  }
}
