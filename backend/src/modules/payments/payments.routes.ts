import { Router, type NextFunction, type Request, type Response } from "express";
import { z } from "zod";
import { prisma } from "../../config/database";
import type { Prisma } from "../../generated/prisma/client";
import { requireAuth } from "../../middleware/auth.middleware";
import { rateLimit } from "../../middleware/rate-limit.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { ApiError, ok } from "../../utils/response";
import { bookingInclude, createBookingSchema } from "../bookings/booking.service";
import { nepalDayRange } from "../trips/trips.routes";
import { KhaltiError, testConnection } from "./khalti";
import { adminPaymentConfig, loadPaymentConfig, paymentConfigSchema, paymentOptions, savePaymentConfig } from "./payment-config";
import { checkoutView, paymentState, refreshPayment, refund, resolveReview, startKhaltiCheckout, syncPayment } from "./payments.service";

export const paymentsRoutes = Router();

const withPayment = { ...bookingInclude, payment: true } as const;
const isStaff = (req: Request) => req.user!.role === "ADMIN" || req.user!.role === "COUNTER_STAFF";

/** Money and gateway keys: checks the account itself, because a token can outlive a disabled or demoted admin. */
const requireAdmin =
  (level: "admin" | "super") =>
  async (req: Request, _res: Response, next: NextFunction) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.sub }, select: { role: true, isActive: true, isSuperAdmin: true } });
    if (user?.role !== "ADMIN" || !user.isActive) throw new ApiError(403, "You do not have permission");
    if (level === "super" && !user.isSuperAdmin) throw new ApiError(403, "Only a super administrator can manage payment gateway settings");
    next();
  };

// ---------- Passenger ----------

paymentsRoutes.get("/options", async (_req, res) => ok(res, await paymentOptions()));

paymentsRoutes.post(
  "/khalti/initiate",
  requireAuth,
  rateLimit({ windowMs: 60_000, max: 6 }),
  validate({ body: createBookingSchema.extend({ client: z.enum(["web", "app"]).default("web") }) }),
  async (req, res) => ok(res, await startKhaltiCheckout(req.body, req.user!.sub), 201),
);

/**
 * Used by the page Khalti returns to, which may be open in a phone's browser
 * where nobody is logged in. The query parameters Khalti adds are ignored: the
 * pidx only selects which payment the server looks up. No passenger details are returned.
 */
paymentsRoutes.post(
  "/khalti/return",
  // Per address, and phones on one mobile network share an address. Khalti itself is asked at most every 3 seconds per payment.
  rateLimit({ windowMs: 60_000, max: 300 }),
  validate({ body: z.object({ pidx: z.string().trim().min(5).max(100) }) }),
  async (req, res) => {
    const { pidx } = req.body as { pidx: string };
    const payment = await prisma.gatewayPayment.findUnique({ where: { pidx } });
    if (!payment) throw new ApiError(404, "Payment not found");
    const verified = await refreshPayment(payment);
    const booking = await prisma.booking.findUniqueOrThrow({ where: { id: payment.bookingId }, include: withPayment });
    // The link to pay again is only for the logged-in passenger.
    ok(res, { ...checkoutView(booking, booking.payment!), paymentUrl: null, verified });
  },
);

/** Current state of the caller's own checkout, verified with Khalti when it is still open. */
paymentsRoutes.post("/bookings/:id/check", requireAuth, rateLimit({ windowMs: 60_000, max: 40 }), async (req, res) => {
  const id = req.params.id as string;
  const found = await prisma.booking.findUnique({ where: { id }, include: { payment: true } });
  if (!found?.payment) throw new ApiError(404, "Payment not found");
  if (found.userId !== req.user!.sub && !isStaff(req)) throw new ApiError(403, "Not your booking");
  const verified = await refreshPayment(found.payment);
  const booking = await prisma.booking.findUniqueOrThrow({ where: { id }, include: withPayment });
  ok(res, { ...checkoutView(booking, booking.payment!), verified });
});

// ---------- Gateway settings (super admin) ----------

paymentsRoutes.use(requireAuth, requireRole("ADMIN"), requireAdmin("admin"));

paymentsRoutes.get("/settings", requireAdmin("super"), async (_req, res) => ok(res, await adminPaymentConfig()));
paymentsRoutes.put("/settings", requireAdmin("super"), validate({ body: paymentConfigSchema }), async (req, res) =>
  ok(res, await savePaymentConfig(req.body, req.user!.sub)),
);
paymentsRoutes.post("/settings/test", requireAdmin("super"), rateLimit({ windowMs: 60_000, max: 10 }), async (_req, res) => {
  const config = await loadPaymentConfig();
  const secret = config.secretFor(config.environment).value;
  if (!secret) throw new ApiError(400, "Add the secret key for this environment first");
  try {
    await testConnection({ environment: config.environment, secret });
  } catch (err) {
    if (err instanceof KhaltiError) throw new ApiError(502, err.message);
    throw err;
  }
  ok(res, { environment: config.environment });
});

// ---------- Payment management (admin) ----------

const FILTER_STATES = ["PAID", "UNPAID", "PENDING", "FAILED", "REFUNDED", "REVIEW"] as const;
const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const filterSchema = z.object({
  q: z.string().trim().optional(),
  from: ymd.optional(),
  to: ymd.optional(),
  vehicleId: z.string().optional(),
  routeId: z.string().optional(),
  method: z.enum(["CASH", "KHALTI"]).optional(),
  status: z.enum(FILTER_STATES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(500).default(20),
});
type Filters = z.infer<typeof filterSchema>;

const STATE_WHERE: Record<(typeof FILTER_STATES)[number], Prisma.BookingWhereInput> = {
  PAID: { paymentStatus: "PAID" },
  UNPAID: { paymentStatus: "UNPAID", status: "CONFIRMED" },
  PENDING: { status: "PENDING" },
  FAILED: { payment: { status: { in: ["FAILED", "EXPIRED", "CANCELED"] } } },
  REFUNDED: { paymentStatus: "REFUNDED" },
  REVIEW: { payment: { needsReview: true } },
};

/** Test money never mixes with real money: only the selected environment is shown. */
function paymentWhere(f: Filters, environment: "sandbox" | "production"): Prisma.BookingWhereInput {
  const range = f.from || f.to ? { ...(f.from && { gte: nepalDayRange(f.from).start }), ...(f.to && { lt: nepalDayRange(f.to).end }) } : null;
  return {
    AND: [
      { OR: [{ payment: null }, { payment: { environment } }] },
      // Unpaid bookings that were simply cancelled never involved money.
      { NOT: { status: "CANCELLED", paymentStatus: "UNPAID", payment: null } },
      range ? { OR: [{ paidAt: range }, { paidAt: null, createdAt: range }] } : {},
      f.vehicleId || f.routeId ? { trip: { vehicleId: f.vehicleId, routeId: f.routeId } } : {},
      // Older cash bookings were saved without a method until they were paid.
      f.method === "CASH" ? { OR: [{ paymentMethod: "CASH" }, { paymentMethod: null }] } : f.method ? { paymentMethod: f.method } : {},
      f.q
        ? {
            OR: [
              { ticketCode: { contains: f.q, mode: "insensitive" } },
              { passengerName: { contains: f.q, mode: "insensitive" } },
              { passengerPhone: { contains: f.q } },
              { paymentRef: { contains: f.q, mode: "insensitive" } },
              { payment: { pidx: f.q } },
              { id: f.q },
            ],
          }
        : {},
    ],
  };
}

async function sum(where: Prisma.BookingWhereInput) {
  const r = await prisma.booking.aggregate({ where, _sum: { totalAmount: true }, _count: true });
  return { count: r._count, amount: r._sum.totalAmount ?? 0 };
}

paymentsRoutes.get("/", validate({ query: filterSchema }), async (req, res) => {
  const f = req.query as unknown as Filters;
  const { environment } = await loadPaymentConfig();
  const base = paymentWhere(f, environment);
  const where: Prisma.BookingWhereInput = f.status ? { AND: [base, STATE_WHERE[f.status]] } : base;
  const only = (...parts: Prisma.BookingWhereInput[]) => sum({ AND: [base, ...parts] });
  const [rows, count, total, cash, khalti, pending, failed, refunded, review] = await Promise.all([
    prisma.booking.findMany({ where, include: withPayment, orderBy: { createdAt: "desc" }, skip: (f.page - 1) * f.pageSize, take: f.pageSize }),
    prisma.booking.count({ where }),
    only(STATE_WHERE.PAID),
    only(STATE_WHERE.PAID, { paymentMethod: "CASH" }),
    only(STATE_WHERE.PAID, { paymentMethod: "KHALTI" }),
    only({ OR: [STATE_WHERE.UNPAID, STATE_WHERE.PENDING] }),
    only(STATE_WHERE.FAILED),
    only(STATE_WHERE.REFUNDED),
    only(STATE_WHERE.REVIEW),
  ]);
  ok(res, {
    environment,
    summary: { total, cash, khalti, pending, failed, refunded, review },
    items: rows.map(({ payment, ...b }) => ({
      bookingId: b.id,
      ticketCode: b.ticketCode,
      bookingStatus: b.status,
      passengerName: b.passengerName,
      passengerPhone: b.passengerPhone,
      route: { origin: b.trip.route.origin, destination: b.trip.route.destination },
      vehicle: b.trip.vehicle.plateNumber,
      departureAt: b.trip.departureAt,
      seats: ((payment?.seats as typeof b.seats | undefined) ?? b.seats).map((s) => s.seatLabel ?? String(s.seatNumber)),
      method: b.paymentMethod,
      amount: b.totalAmount,
      state: payment ? paymentState(b, payment) : b.paymentStatus,
      reference: b.paymentRef,
      paidAt: b.paidAt,
      createdAt: b.createdAt,
      gateway: payment && {
        id: payment.id,
        status: payment.status,
        pidx: payment.pidx,
        transactionId: payment.transactionId,
        needsReview: payment.needsReview,
        reviewReason: payment.reviewReason,
        refundRequested: !!payment.refundRequestedAt,
      },
    })),
    total: count,
    page: f.page,
    pageSize: f.pageSize,
  });
});

paymentsRoutes.get("/bookings/:id/history", async (req, res) => {
  const events = await prisma.paymentEvent.findMany({ where: { bookingId: req.params.id as string }, orderBy: { createdAt: "asc" } });
  const actors = await prisma.user.findMany({ where: { id: { in: events.flatMap((e) => e.actorId ?? []) } }, select: { id: true, name: true } });
  const names = new Map(actors.map((a) => [a.id, a.name]));
  ok(res, events.map(({ id, action, actorId, detail, createdAt }) => ({ id, action, detail, createdAt, actor: actorId ? (names.get(actorId) ?? "Unknown") : null })));
});

const paymentId = (req: Request) => req.params.id as string;

paymentsRoutes.post("/:id/verify", rateLimit({ windowMs: 60_000, max: 30 }), async (req, res) => {
  await syncPayment(paymentId(req), { id: req.user!.sub });
  const { booking, ...payment } = await prisma.gatewayPayment.findUniqueOrThrow({ where: { id: paymentId(req) }, include: { booking: true } });
  ok(res, { state: paymentState(booking, payment), needsReview: payment.needsReview, reviewReason: payment.reviewReason });
});

// Checks every unfinished payment now instead of waiting for the background worker.
paymentsRoutes.post("/reconcile", rateLimit({ windowMs: 60_000, max: 3 }), async (req, res) => {
  const { environment } = await loadPaymentConfig();
  const open = await prisma.gatewayPayment.findMany({
    where: {
      environment,
      pidx: { not: null },
      OR: [{ status: { in: ["INITIATED", "PENDING", "UNKNOWN"] } }, { refundRequestedAt: { not: null }, status: "COMPLETED" }],
    },
    orderBy: { createdAt: "asc" },
    take: 50,
    select: { id: true },
  });
  let failed = 0;
  // A few at a time, to stay polite to Khalti.
  for (let i = 0; i < open.length; i += 5) {
    const results = await Promise.allSettled(open.slice(i, i + 5).map((p) => syncPayment(p.id, { id: req.user!.sub })));
    failed += results.filter((r) => r.status === "rejected").length;
  }
  ok(res, { checked: open.length, failed });
});

paymentsRoutes.post(
  "/:id/refund",
  rateLimit({ windowMs: 60_000, max: 10 }),
  validate({
    body: z.object({
      reason: z.string().trim().min(3, "Give a reason").max(300),
      mobile: z.string().trim().regex(/^9\d{9}$/, "Enter a 10-digit mobile number").optional(),
    }),
  }),
  async (req, res) => {
    await refund(paymentId(req), req.body, { id: req.user!.sub });
    ok(res, { status: (await prisma.gatewayPayment.findUniqueOrThrow({ where: { id: paymentId(req) } })).status });
  },
);

paymentsRoutes.post("/:id/resolve", validate({ body: z.object({ note: z.string().trim().min(3, "Write what was done").max(500) }) }), async (req, res) => {
  await resolveReview(paymentId(req), (req.body as { note: string }).note, { id: req.user!.sub });
  ok(res, { resolved: true });
});
