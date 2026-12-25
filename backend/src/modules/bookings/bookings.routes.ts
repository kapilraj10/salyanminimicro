import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database";
import type { Prisma } from "../../generated/prisma/client";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { ApiError, ok } from "../../utils/response";
import { cancelBooking, isOpen, recordEvent } from "../payments/payments.service";
import { loadPaymentConfig } from "../payments/payment-config";
import { broadcastSeats } from "../trips/seat-state";
import { nepalDayRange } from "../trips/trips.routes";
import { inTransaction, lockTrip } from "../vehicles/layout.service";
import { bookingInclude, createBooking, createBookingSchema, seatConflict, type BookingInput } from "./booking.service";

export const bookingsRoutes = Router();
bookingsRoutes.use(requireAuth);

// Cash booking: confirmed now, paid at the counter or on board. Khalti bookings start at /payments/khalti/initiate.
bookingsRoutes.post("/", validate({ body: createBookingSchema }), async (req, res) => {
  const input = req.body as BookingInput;
  const staff = req.user!.role === "ADMIN" || req.user!.role === "COUNTER_STAFF";
  const { cashEnabled, cashHoldMinutes } = await loadPaymentConfig();
  if (!staff && !cashEnabled) throw new ApiError(400, "Cash payment is not available. Please pay with Khalti.");
  // Bookings made by staff are paid across the counter, so only passengers' own bookings expire.
  const holdExpiresAt = !staff && cashHoldMinutes ? new Date(Date.now() + cashHoldMinutes * 60_000) : null;
  const booking = await inTransaction(async (tx) => {
    const created = await createBooking(tx, input, { userId: req.user!.sub, status: "CONFIRMED", paymentMethod: "CASH", holdExpiresAt });
    await recordEvent(tx, {
      bookingId: created.id,
      action: "CASH_BOOKED",
      actor: staff ? { id: req.user!.sub } : null,
      detail: { amount: created.totalAmount * 100, holdExpiresAt: holdExpiresAt?.toISOString() ?? null },
    });
    return created;
  }).catch(seatConflict);

  await broadcastSeats(input.tripId);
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

// Staff record a payment received, e.g. cash at the counter. Khalti is not accepted here: only a verified lookup can confirm it.
bookingsRoutes.post(
  "/:id/payment",
  requireRole("ADMIN", "COUNTER_STAFF"),
  validate({
    body: z.object({
      status: z.enum(["PAID", "UNPAID", "REFUNDED"]).default("PAID"),
      method: z.enum(["CASH", "ESEWA", "FONEPAY", "CONNECTIPS", "BANK"]).optional(),
      reference: z.string().trim().max(100).optional(),
    }),
  }),
  async (req, res) => {
    const { status, method, reference } = req.body as { status: "PAID" | "UNPAID" | "REFUNDED"; method?: "CASH"; reference?: string };
    const id = req.params.id as string;
    const found = await prisma.booking.findUnique({ where: { id }, select: { tripId: true } });
    if (!found) throw new ApiError(404, "Booking not found");
    if (status === "PAID" && !method) throw new ApiError(400, "Choose a payment method");
    const updated = await inTransaction(async (tx) => {
      // Same lock as expiry and cancellation, so cash cannot be taken for seats that are being released.
      await lockTrip(tx, found.tripId);
      const booking = await tx.booking.findUniqueOrThrow({ where: { id }, include: { payment: true } });
      if (booking.payment && (isOpen(booking.payment.status) || booking.paymentStatus !== "UNPAID")) {
        throw new ApiError(400, "This booking is paid through Khalti. Use Payments to verify or refund it.");
      }
      if (status === "PAID" && booking.status === "CANCELLED") throw new ApiError(400, "Cannot take payment for a cancelled booking");
      if (status === "PAID" && booking.paymentStatus === "PAID") throw new ApiError(409, "This booking is already paid");
      if (status === "REFUNDED" && booking.paymentStatus !== "PAID") throw new ApiError(400, "Only paid bookings can be refunded");
      await recordEvent(tx, {
        bookingId: id,
        action: { PAID: "CASH_COLLECTED", UNPAID: "MARKED_UNPAID", REFUNDED: "CASH_REFUNDED" }[status],
        actor: { id: req.user!.sub },
        detail: { from: booking.paymentStatus, to: status, amount: booking.totalAmount * 100, method: method ?? booking.paymentMethod, reference: reference || booking.paymentRef },
      });
      return tx.booking.update({
        where: { id },
        data:
          status === "PAID"
            ? { paymentStatus: "PAID", paymentMethod: method, paymentRef: reference || null, paidAt: new Date(), holdExpiresAt: null }
            : status === "UNPAID"
              ? { paymentStatus: "UNPAID", paymentMethod: "CASH", paymentRef: null, paidAt: null }
              : { paymentStatus: "REFUNDED" },
        include: bookingInclude,
      });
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

  const own = booking.userId === req.user!.sub;
  const reason = (req.body as { reason?: string }).reason || (isStaff && !own ? "Cancelled by staff" : "Cancelled by passenger");
  ok(res, await cancelBooking(booking.id, { reason, staff: isStaff, actor: isStaff ? { id: req.user!.sub } : null }));
});
