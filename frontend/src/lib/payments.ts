import { post } from "@/lib/api";

export type PaymentOptions = { cash: boolean; khalti: boolean; sandbox: boolean; cashHoldMinutes: number };
export type PaymentState = "PAID" | "WAITING" | "PROCESSING" | "FAILED" | "CANCELED" | "EXPIRED" | "REVIEW" | "REFUNDED";
/** The state of one Khalti checkout, as verified by the backend. */
export type Checkout = {
  bookingId: string;
  tripId: string;
  state: PaymentState;
  amount: number;
  paymentUrl: string | null;
  expiresAt: string | null;
  client: "web" | "app";
  sandbox: boolean;
  seats: string[];
  trip: { departureAt: string; origin: string; destination: string };
  /** False when Khalti could not be reached, so the state may be out of date. */
  verified?: boolean;
};

export type Passenger = { tripId: string; seatNumbers: number[]; passengerName: string; passengerPhone: string };

export const startKhalti = (body: Passenger) => post<Checkout>("/payments/khalti/initiate", { ...body, client: "web" });
export const checkBooking = (id: string) => post<Checkout>(`/payments/bookings/${encodeURIComponent(id)}/check`);
/** Only the pidx is sent: the other values Khalti puts in the return address prove nothing. */
export const checkReturn = (pidx: string) => post<Checkout>("/payments/khalti/return", { pidx });

/** Leaves for Khalti's own checkout, and nowhere else. */
export function goToKhalti(url: string) {
  const { protocol, hostname } = new URL(url);
  if (protocol !== "https:" || !(hostname === "khalti.com" || hostname.endsWith(".khalti.com"))) throw new Error("Unexpected payment address");
  window.location.assign(url);
}

export const statusPath = (bookingId: string) => `/payment/khalti/return?booking=${encodeURIComponent(bookingId)}`;
/** Opens the installed mobile app on the same booking. */
export const appLink = (bookingId: string) => `salyanminimicro://payment/${encodeURIComponent(bookingId)}`;
