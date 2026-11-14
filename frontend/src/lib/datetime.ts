/** All schedule times are shown in Nepal time regardless of the viewer's clock. */
const TZ = "Asia/Kathmandu";

export const formatTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(new Date(iso));

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(
    new Date(iso),
  );

export const formatDateTime = (iso: string) => `${formatDate(iso)}, ${formatTime(iso)}`;
