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
  trips: (Omit<Trip, "vehicle" | "bookedCount" | "availableSeats"> & { seatCapacity: number; layoutVersion: number; _count: { seats: number } })[];
  seatLayouts: { version: number; capacity: number; createdAt: string }[];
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

type Sum = { count: number; amount: number };
export type PaymentRow = {
  bookingId: string;
  ticketCode: string;
  bookingStatus: Booking["status"];
  passengerName: string;
  passengerPhone: string;
  route: { origin: string; destination: string };
  vehicle: string;
  departureAt: string;
  seats: string[];
  method: Booking["paymentMethod"];
  amount: number;
  /** Payment status of the booking, or the state of its Khalti checkout. */
  state: string;
  reference: string | null;
  paidAt: string | null;
  createdAt: string;
  gateway: {
    id: string;
    status: string;
    pidx: string | null;
    transactionId: string | null;
    needsReview: boolean;
    reviewReason: string | null;
    refundRequested: boolean;
  } | null;
};
export type PaymentList = Paged<PaymentRow> & {
  environment: "sandbox" | "production";
  summary: Record<"total" | "cash" | "khalti" | "pending" | "failed" | "refunded" | "review", Sum>;
};
export type PaymentFilters = { q?: string; from?: string; to?: string; vehicleId?: string; routeId?: string; method?: string; status?: string; page: number; pageSize: number };
export type PaymentEvent = { id: string; action: string; actor: string | null; detail: Record<string, unknown>; createdAt: string };

type Environment = "sandbox" | "production";
export type GatewaySettings = {
  khaltiEnabled: boolean;
  cashEnabled: boolean;
  environment: Environment;
  websiteUrl: string;
  returnUrl: string;
  cashHoldMinutes: number;
  problems: ("SECRET_MISSING" | "RETURN_URL_INVALID" | "WEBSITE_URL_INVALID" | "HTTPS_REQUIRED")[];
  /** Secret keys are only ever received masked. */
  secrets: Record<Environment, { masked: string | null; source: "database" | "server" | null }>;
  canStoreSecret: boolean;
};
