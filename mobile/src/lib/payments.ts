import { Linking } from "react-native";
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
  sandbox: boolean;
  seats: string[];
  trip: { departureAt: string; origin: string; destination: string };
  /** False when Khalti could not be reached, so the state may be out of date. */
  verified?: boolean;
};

export type BookingInput = { tripId: string; seatNumbers: number[]; passengerName: string; passengerPhone: string };

export const startKhalti = (body: BookingInput) => post<Checkout>("/payments/khalti/initiate", { ...body, client: "app" });
export const checkPayment = (bookingId: string) => post<Checkout>(`/payments/bookings/${encodeURIComponent(bookingId)}/check`);

/** Opens Khalti's own checkout in the phone's browser, and nothing else. PIN and OTP never pass through this app. */
export async function openKhalti(url: string) {
  if (!/^https:\/\/([a-z0-9-]+\.)*khalti\.com\//i.test(url)) throw new Error("Unexpected payment address");
  await Linking.openURL(url);
}
