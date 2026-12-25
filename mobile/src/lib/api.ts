import { AxiosError, create } from "axios";
import type { SeatLayout, SeatOccupancy } from "@/lib/seats";
import { useAuthStore } from "@/store/auth";

/** Production backend. Override with EXPO_PUBLIC_API_URL in mobile/.env (e.g. a local backend while developing). */
export const DEFAULT_API_URL = "https://apisalyanminimicro.sampannatech.online/api";

export const API_URL = process.env.EXPO_PUBLIC_API_URL || DEFAULT_API_URL;

/** Socket.IO runs on the same server, without the /api prefix. */
export const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL ?? API_URL.replace(/\/api\/?$/, "");

export const api = create({ baseURL: API_URL, timeout: 20000 });

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err: AxiosError) => {
    // Expired / invalid session: drop it so the app shows the logged-out state.
    if (err.response?.status === 401 && useAuthStore.getState().token) void useAuthStore.getState().logout();
    return Promise.reject(err);
  },
);

/** Unwraps the `{ success, data }` envelope the backend returns. */
export async function get<T>(url: string, params?: Record<string, unknown>) {
  return (await api.get<{ data: T }>(url, { params })).data.data;
}
export async function post<T>(url: string, body?: unknown) {
  return (await api.post<{ data: T }>(url, body)).data.data;
}

/** Human-readable message from an API error (includes the first field error). */
export function errorMessage(err: unknown, fallback = "Something went wrong") {
  if (err instanceof AxiosError) {
    const body = err.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
    const field = body?.errors && Object.values(body.errors).flat()[0];
    if (body?.message) return field ? `${body.message}: ${field}` : body.message;
    if (!err.response) return `Cannot reach the server (${API_URL}). Check your connection.`;
  }
  return fallback;
}

// ---- Shared types (mirror backend/prisma/schema.prisma) ----
export type Role = "CUSTOMER" | "ADMIN" | "COUNTER_STAFF" | "DRIVER" | "CONDUCTOR";
export type VehicleType = "MINI" | "MICRO" | "HIACE" | "BUS";
export type TripStatus = "SCHEDULED" | "DEPARTED" | "COMPLETED" | "CANCELLED";
export type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED";
export type PaymentStatus = "UNPAID" | "PAID" | "REFUNDED";

export type User = { id: string; name: string; phone: string; email: string | null; role: Role };
export type AuthResult = { user: User; token: string };

export type Route = {
  id: string;
  origin: string;
  destination: string;
  distanceKm: number | null;
  durationMinutes: number;
  baseFare: number;
  stops: string[];
  _count?: { trips: number };
};

export type Trip = {
  id: string;
  departureAt: string;
  fare: number;
  status: TripStatus;
  route: Route;
  vehicle: { id: string; plateNumber: string; type: VehicleType; seatCapacity: number; name?: string | null; isAC?: boolean };
  bookedCount: number;
  availableSeats: number;
  layoutVersion?: number;
  /** Included when a single trip (or a driver's trips) is loaded. */
  seatLayout?: SeatLayout;
} & SeatOccupancy;

/** Socket.IO `seats:updated` payload. */
export type SeatUpdate = SeatOccupancy & { tripId: string; availableSeats: number; layoutVersion: number };

export type Booking = {
  id: string;
  ticketCode: string;
  passengerName: string;
  passengerPhone: string;
  totalAmount: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: "CASH" | "KHALTI" | "ESEWA" | "FONEPAY" | "CONNECTIPS" | "BANK" | null;
  paymentRef: string | null;
  cancelReason: string | null;
  createdAt: string;
  seats: { seatNumber: number; seatLabel?: string | null }[];
  trip: Omit<Trip, "vehicle" | "bookedCount" | "availableSeats"> & {
    vehicle: { plateNumber: string; name?: string | null; type: VehicleType; driverName: string | null; driverPhone: string | null };
  };
};

export type Settings = {
  company: { name: string; nameNe: string; address: string };
  contact: { phone: string; altPhone: string; email: string; website: string; facebook: string };
  policies: { cancellation: string; terms: string; privacy: string };
  preferences: { cancelCutoffHours: number };
};
