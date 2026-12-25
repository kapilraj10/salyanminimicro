import axios, { AxiosError } from "axios";
import type { SeatLayout, SeatOccupancy } from "@/lib/seats";
import { useAuthStore } from "@/store/auth-store";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000/api";
export const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL ?? "http://localhost:5000";

export const api = axios.create({ baseURL: API_URL });

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err: AxiosError) => {
    // Expired / invalid session: drop it so the UI shows the login state.
    if (err.response?.status === 401 && useAuthStore.getState().token) {
      useAuthStore.getState().logout();
    }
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
export async function patch<T>(url: string, body?: unknown) {
  return (await api.patch<{ data: T }>(url, body)).data.data;
}
export async function put<T>(url: string, body?: unknown) {
  return (await api.put<{ data: T }>(url, body)).data.data;
}
export async function del<T>(url: string) {
  return (await api.delete<{ data: T }>(url)).data.data;
}

/** Multipart upload helpers (for image files). */
export async function postForm<T>(url: string, form: FormData) {
  return (await api.post<{ data: T }>(url, form)).data.data;
}
export async function patchForm<T>(url: string, form: FormData) {
  return (await api.patch<{ data: T }>(url, form)).data.data;
}

/** Human-readable message from an API error (includes first field error). */
export function errorMessage(err: unknown, fallback = "Something went wrong") {
  if (err instanceof AxiosError) {
    const body = err.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
    const field = body?.errors && Object.values(body.errors).flat()[0];
    if (body?.message) return field ? `${body.message}: ${field}` : body.message;
    if (!err.response) return "Cannot reach the server. Is the backend running?";
  }
  return fallback;
}

// ---- Shared types (mirror backend/prisma/schema.prisma) ----
export type Role = "CUSTOMER" | "ADMIN" | "COUNTER_STAFF" | "DRIVER" | "CONDUCTOR";
export type FuelType = "DIESEL" | "PETROL" | "EV";
export type PaymentStatus = "UNPAID" | "PAID" | "REFUNDED";
export type PaymentMethod = "CASH" | "ESEWA" | "KHALTI" | "FONEPAY" | "CONNECTIPS" | "BANK";
export type VehicleType = "MINI" | "MICRO" | "HIACE" | "BUS";
export type TripStatus = "SCHEDULED" | "DEPARTED" | "COMPLETED" | "CANCELLED";
export type BookingStatus = "PENDING" | "CONFIRMED" | "CANCELLED";

export type User = { id: string; name: string; phone: string; email: string | null; role: Role; isActive: boolean; isSuperAdmin?: boolean; createdAt: string };
export type Route = {
  id: string;
  origin: string;
  destination: string;
  distanceKm: number | null;
  durationMinutes: number;
  baseFare: number;
  stops: string[];
  isActive: boolean;
  _count?: { trips: number };
};
export type Vehicle = {
  id: string;
  plateNumber: string;
  type: VehicleType;
  seatCapacity: number;
  name: string | null;
  isAC: boolean;
  fuelType: FuelType;
  driverName: string | null;
  driverPhone: string | null;
  conductorName: string | null;
  conductorPhone: string | null;
  imageUrl: string | null;
  isActive: boolean;
  createdAt: string;
  seatLayout: SeatLayout;
  layoutVersion: number;
  _count?: { trips: number };
};
/** Result of saving a vehicle: which upcoming trips could not take the new layout. */
export type SavedVehicle = Vehicle & { layoutSync?: { updated: string[]; kept: { tripId: string; departureAt: string; seats: string[] }[] } };
export type Trip = {
  id: string;
  departureAt: string;
  fare: number;
  status: TripStatus;
  route: Route;
  vehicle: Pick<Vehicle, "id" | "plateNumber" | "type" | "seatCapacity"> & Partial<Pick<Vehicle, "name" | "isAC">>;
  bookedCount: number;
  availableSeats: number;
  layoutVersion?: number;
  /** Included when a single trip is loaded. */
  seatLayout?: SeatLayout;
} & SeatOccupancy;
/** Socket.IO `seats:updated` payload. */
export type SeatUpdate = SeatOccupancy & { tripId: string; availableSeats: number; layoutVersion: number };
export type SeatMark = "AVAILABLE" | "RESERVED" | "PACKED" | "UNAVAILABLE";
export type Booking = {
  id: string;
  ticketCode: string;
  passengerName: string;
  passengerPhone: string;
  totalAmount: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod | null;
  paymentRef: string | null;
  paidAt: string | null;
  cancelReason: string | null;
  cancelledAt: string | null;
  createdAt: string;
  seats: { seatNumber: number; seatLabel?: string | null }[];
  trip: Omit<Trip, "vehicle" | "bookedCount" | "availableSeats"> & {
    vehicle: { plateNumber: string; name?: string | null; type: VehicleType; driverName: string | null; driverPhone: string | null };
  };
  user?: { name: string; phone: string; email?: string | null } | null;
};

export type ImagePlacement = "HERO" | "GALLERY" | "VEHICLE" | "OTHER";
export type SiteImage = {
  id: string;
  title: string;
  caption: string | null;
  placement: ImagePlacement;
  url: string;
  sortOrder: number;
  isActive?: boolean;
  size?: number;
  createdAt?: string;
};
