import type { Booking, Route, Trip, User, Vehicle } from "@/lib/api";

export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

/** Display status; "COMPLETED" is derived (confirmed + trip already departed). */
export type BookingDisplayStatus = "CONFIRMED" | "PENDING" | "CANCELLED" | "COMPLETED";

export type DailyPoint = { day: string; bookings: number; seats: number; revenue: number; cancelled: number };

export type Activity = { type: "booking" | "cancel" | "payment" | "trip"; at: string; title: string; detail: string; ref?: string };

export type DashboardStats = {
  cards: {
    totalBookings: number;
    todayBookings: number;
    yesterdayBookings: number;
    totalRevenue: number;
    paidRevenue: number;
    revenueThisMonth: number;
    revenueLastMonth: number;
    activeTrips: number;
    totalVehicles: number;
    activeVehicles: number;
    passengers: number;
    customers: number;
  };
  trend: DailyPoint[];
  statusDistribution: { status: BookingDisplayStatus; count: number }[];
  upcomingTrips: (Omit<Trip, "availableSeats" | "bookedSeats"> & { bookedCount: number })[];
  recentBookings: (Omit<Booking, "trip"> & { trip: { departureAt: string; route: Route } })[];
  vehicleAvailability: { onTripToday: number; available: number; inactive: number };
  activity: Activity[];
};

export type Reports = {
  range: { from: string; to: string };
  daily: DailyPoint[];
  monthly: { month: string; bookings: number; revenue: number; cancelled: number }[];
  routes: { id: string; origin: string; destination: string; trips: number; bookings: number; seats: number; revenue: number }[];
  vehicles: { id: string; plateNumber: string; seatCapacity: number; trips: number; seats: number; capacity: number; utilization: number }[];
  payments: { paymentStatus: string; paymentMethod: string | null; count: number; amount: number }[];
};

export type AdminUser = User & { _count: { bookings: number } };

export type VehicleDetail = Vehicle & {
  trips: (Omit<Trip, "vehicle" | "bookedCount" | "availableSeats"> & { _count: { seats: number } })[];
};

export type Counter = {
  id: string;
  name: string;
  location: string;
  phone: string | null;
  contactPerson: string | null;
  openingHours: string | null;
  isActive: boolean;
};

export type Settings = {
  company: { name: string; nameNe: string; registrationNo: string; panNo: string; address: string };
  contact: { phone: string; altPhone: string; email: string; website: string; facebook: string };
  policies: { cancellation: string; terms: string; privacy: string };
  preferences: { defaultLanguage: "en" | "ne"; cancelCutoffHours: number };
};

export type BookingFilters = {
  q?: string;
  date?: string;
  routeId?: string;
  status?: BookingDisplayStatus;
  paymentStatus?: "UNPAID" | "PAID" | "REFUNDED";
  page: number;
  pageSize: number;
};
