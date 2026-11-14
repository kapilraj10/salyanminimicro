import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { ApiError, ok } from "../../utils/response";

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
  _count: { select: { seats: true } },
} as const;

function withAvailability<T extends { vehicle: { seatCapacity: number }; _count: { seats: number } }>(trip: T) {
  const { _count, ...rest } = trip;
  return { ...rest, bookedCount: _count.seats, availableSeats: trip.vehicle.seatCapacity - _count.seats };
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

// Public: one trip with its seat map.
tripsRoutes.get("/:id", async (req, res) => {
  const trip = await prisma.trip.findUnique({
    where: { id: req.params.id },
    include: { ...tripInclude, seats: { select: { seatNumber: true } } },
  });
  if (!trip) throw new ApiError(404, "Trip not found");
  const { seats, ...rest } = trip;
  ok(res, { ...withAvailability(rest), bookedSeats: seats.map((s) => s.seatNumber).sort((a, b) => a - b) });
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

  const trip = await prisma.trip.create({
    data: { routeId: route.id, vehicleId: vehicle.id, departureAt: input.departureAt, fare: input.fare ?? route.baseFare },
    include: tripInclude,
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
    if (req.body.vehicleId) {
      // A smaller bus cannot take a trip whose booked seats would not fit.
      const [vehicle, maxSeat] = await Promise.all([
        prisma.vehicle.findUnique({ where: { id: req.body.vehicleId } }),
        prisma.bookingSeat.aggregate({ where: { tripId: id }, _max: { seatNumber: true } }),
      ]);
      if (!vehicle?.isActive) throw new ApiError(400, "Vehicle not found or inactive");
      if ((maxSeat._max.seatNumber ?? 0) > vehicle.seatCapacity) {
        throw new ApiError(400, `Seat ${maxSeat._max.seatNumber} is booked; this vehicle only has ${vehicle.seatCapacity} seats`);
      }
    }
    const trip = await prisma.trip.update({ where: { id }, data: req.body, include: tripInclude });
    ok(res, withAvailability(trip));
  },
);
