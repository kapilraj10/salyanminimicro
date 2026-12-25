import type { Booking } from "./api";

export type BookingState = { key: "pending" | "upcoming" | "completed" | "cancelled"; label: string; tone: "primary" | "muted" | "warn" };

/** "Completed" is derived the same way as the backend: a confirmed booking whose trip has departed. */
export function bookingStatus(b: Booking): BookingState {
  if (b.status === "CANCELLED") return { key: "cancelled", label: "Cancelled", tone: "warn" };
  // An unfinished Khalti payment: the seats are held, but there is no ticket yet.
  if (b.status === "PENDING") return { key: "pending", label: "Payment not finished", tone: "warn" };
  if (new Date(b.trip.departureAt) <= new Date()) return { key: "completed", label: "Completed", tone: "muted" };
  return { key: "upcoming", label: "Confirmed", tone: "primary" };
}
