import type { Booking } from "@/lib/api";
import type { BookingDisplayStatus } from "./types";

const TZ = "Asia/Kathmandu";

export const formatNumber = (n: number) => new Intl.NumberFormat("en-IN").format(n);
export const formatRs = (n: number) => `Rs ${formatNumber(n)}`;
/** Compact money for chart axes: 12.5K, 1.2L (lakh) */
export const formatRsShort = (n: number) =>
  n >= 100000 ? `${(n / 100000).toFixed(n % 100000 ? 1 : 0)}L` : n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}K` : String(n);

export const fmtDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));
export const fmtTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));
export const fmtDateTime = (iso: string) => `${fmtDate(iso)}, ${fmtTime(iso)}`;
export const fmtDayShort = (ymd: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${ymd}T00:00:00Z`));
export const fmtMonth = (ym: string) =>
  new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${ym}-01T00:00:00Z`));

/** Today's date (YYYY-MM-DD) in Nepal. */
export const nepalToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
export const nepalYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
/** HH:mm of an ISO instant, in Nepal time. */
export const nepalHm = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

export const relativeTime = (iso: string) => {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  return d < 30 ? `${d}d ago` : fmtDate(iso);
};

export const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());
export const routeLabel = (r: { origin: string; destination: string }) => `${titleCase(r.origin)} → ${titleCase(r.destination)}`;
export const durationLabel = (min: number) => `${Math.floor(min / 60)}h${min % 60 ? ` ${min % 60}m` : ""}`;

export function bookingDisplayStatus(b: Pick<Booking, "status"> & { trip: { departureAt: string } }): BookingDisplayStatus {
  if (b.status === "CONFIRMED" && new Date(b.trip.departureAt) < new Date()) return "COMPLETED";
  return b.status;
}

/** Percent change, or null when there is no baseline to compare against. */
export function pctChange(current: number, previous: number) {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}
