"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { toast } from "sonner";
import { del, errorMessage, get, patch, post, postForm, put, type Booking, type Route, type Trip, type Vehicle } from "@/lib/api";
import type {
  Activity,
  AdminUser,
  BookingFilters,
  Counter,
  DashboardStats,
  Paged,
  Reports,
  Settings,
  VehicleDetail,
} from "./types";

/** Drop empty values so they are not sent as query params. */
const clean = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== null)) as Partial<T>;

// ---------- queries ----------
export const useDashboardStats = () =>
  useQuery({ queryKey: ["admin", "stats"], queryFn: () => get<DashboardStats>("/admin/stats"), refetchInterval: 60_000 });

export const useActivity = () =>
  useQuery({ queryKey: ["admin", "activity"], queryFn: () => get<Activity[]>("/admin/activity", { limit: 15 }), refetchInterval: 60_000 });

export const useReports = (from: string, to: string) =>
  useQuery({ queryKey: ["admin", "reports", from, to], queryFn: () => get<Reports>("/admin/reports", { from, to }), placeholderData: keepPreviousData });

export const useBookings = (f: BookingFilters) =>
  useQuery({
    queryKey: ["admin", "bookings", f],
    queryFn: () => get<Paged<Booking>>("/bookings", clean(f)),
    placeholderData: keepPreviousData,
  });

export const useBooking = (id: string | null) =>
  useQuery({ queryKey: ["admin", "booking", id], queryFn: () => get<Booking>(`/bookings/${id}`), enabled: !!id });

export const useRoutesAll = () => useQuery({ queryKey: ["admin", "routes"], queryFn: () => get<Route[]>("/routes/all") });
export const useVehicles = () => useQuery({ queryKey: ["admin", "vehicles"], queryFn: () => get<Vehicle[]>("/vehicles") });
export const useVehicle = (id: string | null) =>
  useQuery({ queryKey: ["admin", "vehicle", id], queryFn: () => get<VehicleDetail>(`/vehicles/${id}`), enabled: !!id });

export const useTrips = (f: { date?: string; routeId?: string; status?: string; scope: "upcoming" | "past" | "all" }) =>
  useQuery({ queryKey: ["admin", "trips", f], queryFn: () => get<Trip[]>("/trips", clean(f)), placeholderData: keepPreviousData });

export const useUsers = (f: { group?: "staff" | "customers"; role?: string; q?: string }) =>
  useQuery({ queryKey: ["admin", "users", f], queryFn: () => get<AdminUser[]>("/users", clean(f)), placeholderData: keepPreviousData });

export const useCounters = () => useQuery({ queryKey: ["admin", "counters"], queryFn: () => get<Counter[]>("/counters/all") });
export const useSettings = () => useQuery({ queryKey: ["admin", "settings"], queryFn: () => get<Settings>("/settings") });

// ---------- mutations ----------
/**
 * Mutation that shows a toast on success/failure and refreshes the given admin
 * caches (plus the dashboard, whose numbers depend on everything).
 */
export function useAdminMutation<TVars, TData = unknown>(
  fn: (vars: TVars) => Promise<TData>,
  opts: { success?: string | ((data: TData) => string); invalidate: QueryKey[]; onSuccess?: (data: TData) => void },
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (data) => {
      for (const key of [...opts.invalidate, ["admin", "stats"], ["admin", "activity"]]) void qc.invalidateQueries({ queryKey: key });
      if (opts.success) toast.success(typeof opts.success === "function" ? opts.success(data) : opts.success);
      opts.onSuccess?.(data);
    },
    onError: (err) => toast.error(errorMessage(err)),
  });
}

export const api = {
  createRoute: (body: unknown) => post<Route>("/routes", body),
  updateRoute: ({ id, ...body }: { id: string } & Record<string, unknown>) => patch<Route>(`/routes/${id}`, body),
  deleteRoute: (id: string) => del<Route>(`/routes/${id}`),
  createVehicle: (body: unknown) => post<Vehicle>("/vehicles", body),
  updateVehicle: ({ id, ...body }: { id: string } & Record<string, unknown>) => patch<Vehicle>(`/vehicles/${id}`, body),
  uploadVehicleImage: ({ id, file }: { id: string; file: File }) => {
    const fd = new FormData();
    fd.append("file", file);
    return postForm<Vehicle>(`/vehicles/${id}/image`, fd);
  },
  removeVehicleImage: (id: string) => del<Vehicle>(`/vehicles/${id}/image`),
  createTrip: (body: unknown) => post<Trip>("/trips", body),
  updateTrip: ({ id, ...body }: { id: string } & Record<string, unknown>) => patch<Trip>(`/trips/${id}`, body),
  cancelBooking: ({ id, reason }: { id: string; reason?: string }) => post<Booking>(`/bookings/${id}/cancel`, { reason }),
  setPayment: ({ id, ...body }: { id: string; status: string; method?: string; reference?: string }) =>
    post<Booking>(`/bookings/${id}/payment`, body),
  createUser: (body: unknown) => post<AdminUser>("/users", body),
  updateUser: ({ id, ...body }: { id: string } & Record<string, unknown>) => patch<AdminUser>(`/users/${id}`, body),
  createCounter: (body: unknown) => post<Counter>("/counters", body),
  updateCounter: ({ id, ...body }: { id: string } & Record<string, unknown>) => patch<Counter>(`/counters/${id}`, body),
  deleteCounter: (id: string) => del<Counter>(`/counters/${id}`),
  saveSettings: ({ section, value }: { section: keyof Settings; value: unknown }) => put<Settings>(`/settings/${section}`, value),
};
