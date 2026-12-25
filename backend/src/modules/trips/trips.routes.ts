import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database";
import type { SeatMark, TripStatus } from "../../generated/prisma/client";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { ApiError, ok } from "../../utils/response";
import { applyLayout, currentLayout, inTransaction, lockTrip, lockVehicle, occupiedSeats, tripLayout } from "../vehicles/layout.service";
import { layoutConflicts, sellableSeats, type SeatLayout } from "../vehicles/seat-layout";
import { broadcastSeats, presentTripSeats, seatStateInclude } from "./seat-state";

/** Nepal is UTC+05:45; a "date" in the UI means a Nepal calendar day. */
export function nepalDayRange(ymd: string) {
  const start = new Date(`${ymd}T00:00:00+05:45`);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
  return { start, end };
}

const searchSchema = z.object({
  from: z.string().trim().toLowerCase(),
  to: z.string().trim().toLowerCase(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
});

const createTripSchema = z.object({
  routeId: z.string().min(1),
  vehicleId: z.string().min(1),
  departureAt: z.coerce.date(),
  fare: z.coerce.number().int().positive().optional(),
});

const tripInclude = {
  route: true,
  vehicle: { select: { id: true, plateNumber: true, name: true, type: true, seatCapacity: true, isAC: true } },
  seatLayout: { select: { version: true, capacity: true } },
  _count: { select: { seats: true, seatMarks: true } },
} as const;

/** Counts use the trip's own layout snapshot, which can differ from the vehicle's current one. */
function withAvailability<
  T extends {
    vehicle: { seatCapacity: number };
    seatLayout: { version: number; capacity: number } | null;
    _count: { seats: number; seatMarks: number };
  },
>(trip: T) {
  const { _count, seatLayout, ...rest } = trip;
  const seatCapacity = seatLayout?.capacity ?? trip.vehicle.seatCapacity;
  return {
    ...rest,
    vehicle: { ...trip.vehicle, seatCapacity },
    layoutVersion: seatLayout?.version ?? 1,
    bookedCount: _count.seats,
    availableSeats: Math.max(0, seatCapacity - _count.seats - _count.seatMarks),
  };
}

export const tripsRoutes = Router();

// Public: search trips by route and date.
tripsRoutes.get("/search", validate({ query: searchSchema }), async (req, res) => {
  const { from, to, date } = req.query as unknown as z.infer<typeof searchSchema>;
  const { start, end } = nepalDayRange(date);
  const trips = await prisma.trip.findMany({
    where: {
      status: "SCHEDULED",
      departureAt: { gte: start > new Date() ? start : new Date(), lt: end },
      route: { origin: from, destination: to, isActive: true },
    },
    include: tripInclude,
    orderBy: { departureAt: "asc" },
  });
  ok(res, trips.map(withAvailability));
});

// Admin / counter: list trips, optionally by date.
tripsRoutes.get(
  "/",
  requireAuth,
  requireRole("ADMIN", "COUNTER_STAFF"),
  validate({
    query: z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      routeId: z.string().optional(),
      status: z.enum(["SCHEDULED", "DEPARTED", "COMPLETED", "CANCELLED"]).optional(),
      scope: z.enum(["upcoming", "past", "all"]).default("upcoming"),
    }),
  }),
  async (req, res) => {
    const { date, routeId, status, scope } = req.query as {
      date?: string;
      routeId?: string;
      status?: "SCHEDULED" | "DEPARTED" | "COMPLETED" | "CANCELLED";
      scope: "upcoming" | "past" | "all";
    };
    const range = date ? nepalDayRange(date) : undefined;
    const since = new Date(Date.now() - 86400000);
    const trips = await prisma.trip.findMany({
      where: {
        routeId,
        status,
        departureAt: range
          ? { gte: range.start, lt: range.end }
          : scope === "upcoming"
            ? { gte: since }
            : scope === "past"
              ? { lt: since }
              : undefined,
      },
      include: tripInclude,
      orderBy: { departureAt: scope === "past" ? "desc" : "asc" },
      take: 300,
    });
    ok(res, trips.map(withAvailability));
  },
);

// Driver: upcoming trips of the vehicles assigned to them, with seat maps (no passenger details).
tripsRoutes.get("/assigned", requireAuth, requireRole("DRIVER"), async (req, res) => {
  const trips = await prisma.trip.findMany({
    where: {
      status: { in: ["SCHEDULED", "DEPARTED"] },
      departureAt: { gte: new Date(Date.now() - 86400000) },
      vehicle: { assignment: { driver: { id: req.user!.sub, isActive: true, role: "DRIVER" } } },
    },
    include: { route: true, ...seatStateInclude },
    orderBy: { departureAt: "asc" },
    take: 20,
  });
  ok(res, trips.map(presentTripSeats));
});

// Public: one trip with its seat map.
tripsRoutes.get("/:id", async (req, res) => {
  const trip = await prisma.trip.findUnique({
    where: { id: req.params.id },
    include: { route: true, ...seatStateInclude },
  });
  if (!trip) throw new ApiError(404, "Trip not found");
  ok(res, presentTripSeats(trip));
});

tripsRoutes.post("/", requireAuth, requireRole("ADMIN"), validate({ body: createTripSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof createTripSchema>;
  const [route, vehicle] = await Promise.all([
    prisma.route.findUnique({ where: { id: input.routeId } }),
    prisma.vehicle.findUnique({ where: { id: input.vehicleId } }),
  ]);
  if (!route?.isActive) throw new ApiError(400, "Route not found or inactive");
  if (!vehicle?.isActive) throw new ApiError(400, "Vehicle not found or inactive");
  if (input.departureAt <= new Date()) throw new ApiError(400, "Departure time must be in the future");

  const trip = await inTransaction(async (tx) => {
    await lockVehicle(tx, vehicle.id);
    const { id: seatLayoutId } = await currentLayout(tx, vehicle.id);
    return tx.trip.create({
      data: { routeId: route.id, vehicleId: vehicle.id, departureAt: input.departureAt, fare: input.fare ?? route.baseFare, seatLayoutId },
      include: tripInclude,
    });
  });
  ok(res, withAvailability(trip), 201);
});

tripsRoutes.patch(
  "/:id",
  requireAuth,
  requireRole("ADMIN"),
  validate({
    body: z.object({
      status: z.enum(["SCHEDULED", "DEPARTED", "COMPLETED", "CANCELLED"]).optional(),
      fare: z.coerce.number().int().positive().optional(),
      departureAt: z.coerce.date().optional(),
      vehicleId: z.string().min(1).optional(),
    }),
  }),
  async (req, res) => {
    const id = req.params.id as string;
    const { vehicleId, ...data } = req.body as { vehicleId?: string; status?: TripStatus; fare?: number; departureAt?: Date };
    const { trip, moved } = await inTransaction(async (tx) => {
      if (vehicleId) await lockVehicle(tx, vehicleId);
      await lockTrip(tx, id);
      const before = await tx.trip.findUnique({ where: { id } });
      if (!before) throw new ApiError(404, "Trip not found");
      const moved = !!vehicleId && vehicleId !== before.vehicleId;
      if (moved) {
        // Seats already booked or held must exist, with the same label, on the new vehicle.
        const vehicle = await tx.vehicle.findUnique({ where: { id: vehicleId } });
        if (!vehicle?.isActive) throw new ApiError(400, "Vehicle not found or inactive");
        const row = await currentLayout(tx, vehicle.id);
        const missing = layoutConflicts(await occupiedSeats(tx, id), row.layout as SeatLayout);
        if (missing.length) {
          throw new ApiError(400, `Seat(s) ${missing.join(", ")} are booked or held but not available on vehicle ${vehicle.plateNumber}`);
        }
        await tx.trip.update({ where: { id }, data: { vehicleId } });
        await applyLayout(tx, id, row);
      }
      return { moved, trip: await tx.trip.update({ where: { id }, data, include: tripInclude }) };
    });
    if (moved) await broadcastSeats(id);
    ok(res, withAvailability(trip));
  },
);

// Take seats off sale for one trip, or put them back (AVAILABLE). Booked seats are never touched.
tripsRoutes.put(
  "/:id/seats",
  requireAuth,
  requireRole("ADMIN"),
  validate({
    body: z.object({
      seatNumbers: z.array(z.number().int().positive()).min(1, "Choose at least one seat").max(60),
      status: z.enum(["AVAILABLE", "RESERVED", "PACKED", "UNAVAILABLE"]),
    }),
  }),
  async (req, res) => {
    const id = req.params.id as string;
    const { status, seatNumbers } = req.body as { seatNumbers: number[]; status: "AVAILABLE" | SeatMark };
    const numbers = [...new Set(seatNumbers)];
    await inTransaction(async (tx) => {
      await lockTrip(tx, id);
      const trip = await tx.trip.findUnique({
        where: { id },
        include: { vehicle: true, seatLayout: true, seats: { where: { seatNumber: { in: numbers } } } },
      });
      if (!trip) throw new ApiError(404, "Trip not found");
      if (trip.status !== "SCHEDULED") throw new ApiError(400, "Only scheduled trips can be changed");
      if (trip.seats.length) throw new ApiError(409, "One or more of those seats are booked or being paid for. Cancel the booking first.");
      const sold = new Set(sellableSeats(tripLayout(trip)).map((s) => s.number));
      if (numbers.some((n) => !sold.has(n))) throw new ApiError(400, "One or more of those seats cannot be sold on this vehicle");
      await tx.tripSeatMark.deleteMany({ where: { tripId: id, seatNumber: { in: numbers } } });
      if (status !== "AVAILABLE") {
        await tx.tripSeatMark.createMany({
          data: numbers.map((seatNumber) => ({ tripId: id, seatNumber, mark: status, createdById: req.user!.sub })),
        });
      }
    });
    await broadcastSeats(id);
    const trip = await prisma.trip.findUniqueOrThrow({ where: { id }, include: { route: true, ...seatStateInclude } });
    ok(res, presentTripSeats(trip));
  },
);
