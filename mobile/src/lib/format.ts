/**
 * All schedule times are Nepal time (UTC+05:45, no daylight saving) regardless of the phone's clock.
 * Computed by hand so it does not depend on the JS engine's Intl time-zone data.
 */
const NEPAL_OFFSET_MS = (5 * 60 + 45) * 60 * 1000;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** A Date whose UTC fields read as the Nepal wall-clock time. */
const nepal = (d: Date | string) => new Date(new Date(d).getTime() + NEPAL_OFFSET_MS);

/** YYYY-MM-DD of the Nepal calendar day, `offsetDays` from today. */
export function nepalYmd(offsetDays = 0) {
  return nepal(new Date(Date.now() + offsetDays * 86400000)).toISOString().slice(0, 10);
}

/** Date picked in the phone's calendar -> YYYY-MM-DD (the user picked a calendar day, not an instant). */
export function localYmd(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** YYYY-MM-DD -> local Date at noon (for the date picker). */
export function ymdToDate(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d, 12);
}

export function formatTime(iso: string) {
  const d = nepal(iso);
  const h = d.getUTCHours();
  return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export function formatDate(iso: string) {
  const d = nepal(iso);
  return `${DAYS[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export const formatDateTime = (iso: string) => `${formatDate(iso)}, ${formatTime(iso)}`;

/** "2026-11-21" -> "Sat, 21 Nov 2026" */
export const formatYmd = (ymd: string) => formatDate(`${ymd}T00:00:00+05:45`);

export function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`;
}

const KNOWN_PLACES: Record<string, string> = {
  salyan: "Salyan (Khalanga)",
  nepalgunj: "Nepalgunj",
  kathmandu: "Kathmandu",
  ghorahi: "Ghorahi",
  tulsipur: "Tulsipur",
  srinagar: "Srinagar",
};

/** Places are stored lower-case; show a friendly label. `short` drops the bracketed part. */
export function placeLabel(key: string, short = false) {
  const label = KNOWN_PLACES[key] ?? key.replace(/\b\w/g, (c) => c.toUpperCase());
  return short ? label.replace(/\s*\(.*\)$/, "") : label;
}

export const rs = (amount: number) => `Rs ${amount.toLocaleString("en-IN")}`;

/** 9857822922 -> 985-7822922 */
export const formatPhone = (phone: string) => (phone.length === 10 ? `${phone.slice(0, 3)}-${phone.slice(3)}` : phone);

export const isValidPhone = (phone: string) => /^9\d{9}$/.test(phone.trim());
