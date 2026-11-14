import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database";
import { Prisma } from "../../generated/prisma/client";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { emitSeatUpdate } from "../../sockets/seat.socket";
import { generateTicketCode } from "../../utils/generate-ticket";
import { ApiError, ok } from "../../utils/response";
import { nepaliPhone } from "../auth/auth.validation";
import { nepalDayRange } from "../trips/trips.routes";

const MAX_SEATS_PER_BOOKING = 6;

const createBookingSchema = z.object({
  tripId: z.string().min(1),
  seatNumbers: z
    .array(z.number().int().positive())
    .min(1, "Choose at least one seat")
    .max(MAX_SEATS_PER_BOOKING, `At most ${MAX_SEATS_PER_BOOKING} seats per booking`)
    .refine((s) => new Set(s).size === s.length, "Duplicate seat numbers"),
  passengerName: z.string().trim().min(2).max(100),
  passengerPhone: nepaliPhone,
});

export const bookingInclude = {
  seats: { select: { seatNumber: true }, orderBy: { seatNumber: "asc" } },
  trip: {
    include: {
      route: true,
      vehicle: { select: { plateNumber: true, name: true, type: true, driverName: true, driverPhone: true } },
    },
  },
} as const;

async function bookedSeatsFor(tripId: string) {
  const seats = await prisma.bookingSeat.findMany({ where: { tripId }, select: { seatNumber: true } });
  return seats.map((s) => s.seatNumber).sort((a, b) => a - b);
}

export const bookingsRoutes = Router();
bookingsRoutes.use(requireAuth);

bookingsRoutes.post("/", validate({ body: createBookingSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof createBookingSchema>;
  const trip = await prisma.trip.findUnique({ where: { id: input.tripId }, include: { vehicle: true } });
  if (!trip) throw new ApiError(404, "Trip not found");
  if (trip.status !== "SCHEDULED" || trip.departureAt <= new Date()) {
    throw new ApiError(400, "This trip is no longer open for booking");
  }
  const invalid = input.seatNumbers.filter((n) => n > trip.vehicle.seatCapacity);
  if (invalid.length) throw new ApiError(400, `Seat(s) ${invalid.join(", ")} do not exist on this vehicle`);

  let booking;
  try {
    booking = await prisma.booking.create({
      data: {
        ticketCode: generateTicketCode(),
        tripId: trip.id,
        userId: req.user!.sub,
        passengerName: input.passengerName,
        passengerPhone: input.passengerPhone,
        totalAmount: trip.fare * input.seatNumbers.length,
        status: "CONFIRMED",
        seats: { create: input.seatNumbers.map((seatNumber) => ({ seatNumber, tripId: trip.id })) },
      },
      include: bookingInclude,
    });
  } catch (err) {
    // Unique (tripId, seatNumber) violated: someone else took a seat first.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new ApiError(409, "One or more of those seats were just booked. Please pick again.");
    }
    throw err;
  }

  emitSeatUpdate(trip.id, await bookedSeatsFor(trip.id));
  ok(res, booking, 201);
});

bookingsRoutes.get("/me", async (req, res) => {
  const bookings = await prisma.booking.findMany({
    where: { userId: req.user!.sub },
    include: bookingInclude,
    orderBy: { createdAt: "desc" },
  });
  ok(res, bookings);
});

const listSchema = z.object({
  q: z.string().trim().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  routeId: z.string().optional(),
  tripId: z.string().optional(),
  status: z.enum(["PENDING", "CONFIRMED", "CANCELLED", "COMPLETED"]).optional(),
  paymentStatus: z.enum(["UNPAID", "PAID", "REFUNDED"]).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

/** "COMPLETED" is derived: a confirmed booking whose trip has departed. */
function statusWhere(status?: z.infer<typeof listSchema>["status"]): Prisma.BookingWhereInput {
  const now = new Date();
  if (status === "COMPLETED") return { status: "CONFIRMED", trip: { departureAt: { lt: now } } };
  if (status === "CONFIRMED") return { status: "CONFIRMED", trip: { departureAt: { gte: now } } };
  return status ? { status } : {};
}

bookingsRoutes.get("/", requireRole("ADMIN", "COUNTER_STAFF"), validate({ query: listSchema }), async (req, res) => {
  const f = req.query as unknown as z.infer<typeof listSchema>;
  const range = f.date ? nepalDayRange(f.date) : undefined;
  const where: Prisma.BookingWhereInput = {
    AND: [
      statusWhere(f.status),
      f.paymentStatus ? { paymentStatus: f.paymentStatus } : {},
      f.tripId ? { tripId: f.tripId } : {},
      f.routeId || range
        ? { trip: { ...(f.routeId && { routeId: f.routeId }), ...(range && { departureAt: { gte: range.start, lt: range.end } }) } }
        : {},
      f.q
        ? {
            OR: [
              { ticketCode: { contains: f.q, mode: "insensitive" } },
              { passengerName: { contains: f.q, mode: "insensitive" } },
              { passengerPhone: { contains: f.q } },
              { paymentRef: { contains: f.q, mode: "insensitive" } },
            ],
          }
        : {},
    ],
  };
  const [items, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      include: { ...bookingInclude, user: { select: { name: true, phone: true } } },
      orderBy: { createdAt: "desc" },
      skip: (f.page - 1) * f.pageSize,
      take: f.pageSize,
    }),
    prisma.booking.count({ where }),
  ]);
  ok(res, { items, total, page: f.page, pageSize: f.pageSize });
});

bookingsRoutes.get("/:id", async (req, res) => {
  const booking = await prisma.booking.findUnique({
    where: { id: req.params.id as string },
    include: { ...bookingInclude, user: { select: { name: true, phone: true, email: true } } },
  });
  if (!booking) throw new ApiError(404, "Booking not found");
  const isStaff = req.user!.role === "ADMIN" || req.user!.role === "COUNTER_STAFF";
  if (booking.userId !== req.user!.sub && !isStaff) throw new ApiError(403, "Not your booking");
  ok(res, booking);
});

// Staff record a payment received (e.g. cash at the counter). Online gateways are not integrated yet.
bookingsRoutes.post(
  "/:id/payment",
  requireRole("ADMIN", "COUNTER_STAFF"),
  validate({
    body: z.object({
      status: z.enum(["PAID", "UNPAID", "REFUNDED"]).default("PAID"),
      method: z.enum(["CASH", "ESEWA", "KHALTI", "FONEPAY", "CONNECTIPS", "BANK"]).optional(),
      reference: z.string().trim().max(100).optional(),
    }),
  }),
  async (req, res) => {
    const { status, method, reference } = req.body as { status: "PAID" | "UNPAID" | "REFUNDED"; method?: "CASH"; reference?: string };
    const booking = await prisma.booking.findUnique({ where: { id: req.params.id as string } });
    if (!booking) throw new ApiError(404, "Booking not found");
    if (status === "PAID" && !method) throw new ApiError(400, "Choose a payment method");
    if (status === "PAID" && booking.status === "CANCELLED") throw new ApiError(400, "Cannot take payment for a cancelled booking");
    if (status === "REFUNDED" && booking.paymentStatus !== "PAID") throw new ApiError(400, "Only paid bookings can be refunded");
    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data:
        status === "PAID"
          ? { paymentStatus: "PAID", paymentMethod: method, paymentRef: reference || null, paidAt: new Date() }
          : status === "UNPAID"
            ? { paymentStatus: "UNPAID", paymentMethod: null, paymentRef: null, paidAt: null }
            : { paymentStatus: "REFUNDED" },
      include: bookingInclude,
    });
    ok(res, updated);
  },
);

bookingsRoutes.post("/:id/cancel", validate({ body: z.object({ reason: z.string().trim().max(300).optional() }) }), async (req, res) => {
  const booking = await prisma.booking.findUnique({ where: { id: req.params.id as string }, include: { trip: true } });
  if (!booking) throw new ApiError(404, "Booking not found");
  const isStaff = req.user!.role === "ADMIN" || req.user!.role === "COUNTER_STAFF";
  if (booking.userId !== req.user!.sub && !isStaff) throw new ApiError(403, "Not your booking");
  if (booking.status === "CANCELLED") throw new ApiError(400, "Booking is already cancelled");
  if (!isStaff && booking.trip.departureAt <= new Date()) throw new ApiError(400, "The trip has already departed");

  const [, updated] = await prisma.$transaction([
    prisma.bookingSeat.deleteMany({ where: { bookingId: booking.id } }),
    prisma.booking.update({
      where: { id: booking.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelReason: (req.body as { reason?: string }).reason || (isStaff && booking.userId !== req.user!.sub ? "Cancelled by staff" : "Cancelled by passenger"),
      },
      include: bookingInclude,
    }),
  ]);
  emitSeatUpdate(booking.tripId, await bookedSeatsFor(booking.tripId));
  ok(res, updated);
});
