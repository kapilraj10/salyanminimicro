import { prisma } from "../../config/database";
import type { Booking, GatewayPayment, GatewayStatus, Prisma } from "../../generated/prisma/client";
import { ApiError } from "../../utils/response";
import { bookingInclude, createBooking, releaseBooking, restoreSeats, seatConflict, type BookingInput } from "../bookings/booking.service";
import { broadcastSeats } from "../trips/seat-state";
import { inTransaction, lockTrip, type Tx } from "../vehicles/layout.service";
import { initiatePayment, KhaltiError, lookupPayment, refundPayment, type Lookup } from "./khalti";
import { loadPaymentConfig } from "./payment-config";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** Khalti may still finish a payment started just before the link expired. */
const EXPIRY_GRACE = 10 * MINUTE;
/** Late successes are looked for until this long after the link expired. */
const LATE_WINDOW = 24 * HOUR;
/** A session with less time than this left is not worth reopening. */
const MIN_RESUME = MINUTE;
const MAX_OPEN_CHECKOUTS = 3;

type SeatRef = { seatNumber: number; seatLabel: string | null };
export type Actor = { id: string } | null;

const OPEN: GatewayStatus[] = ["CREATED", "INITIATED", "PENDING", "UNKNOWN"];
export const isOpen = (status: GatewayStatus) => OPEN.includes(status);
const inMs = (ms: number) => new Date(Date.now() + ms);

export type ReviewReason =
  | "AMOUNT_MISMATCH"
  | "IDENTIFIER_MISMATCH"
  | "UNKNOWN_STATUS"
  | "STUCK_PENDING"
  | "CANNOT_VERIFY"
  | "SEATS_UNAVAILABLE"
  | "PAID_AFTER_CANCEL"
  | "REFUND_DUE"
  | "PARTIAL_REFUND"
  | "STATUS_REVERSED";

export function recordEvent(tx: Tx, event: { bookingId?: string; paymentId?: string; action: string; actor?: Actor; detail?: Prisma.InputJsonObject }) {
  const { actor, detail = {}, ...rest } = event;
  return tx.paymentEvent.create({ data: { ...rest, actorId: actor?.id, detail } });
}

// ---------- Starting a checkout ----------

const sameSeats = (a: number[], b: number[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

/**
 * Holds the seats, then opens a Khalti session for the price in our database.
 * Repeating the same request returns the session that is already open.
 */
export async function startKhaltiCheckout(input: BookingInput & { client: "web" | "app" }, userId: string) {
  const config = await loadPaymentConfig();
  if (!config.khaltiEnabled || config.problems.length) throw new ApiError(503, "Khalti payment is not available right now. Please choose another method.");
  const { environment } = config;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, isActive: true } });
  if (!user?.isActive) throw new ApiError(403, "This account has been disabled");

  const { booking, payment, reused } = await inTransaction(async (tx) => {
    // The user lock makes the limit on open checkouts hold for parallel requests on different trips.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR NO KEY UPDATE`;
    await lockTrip(tx, input.tripId);
    const open = await tx.booking.findMany({
      where: { userId, status: "PENDING", payment: { status: { in: OPEN } } },
      include: { ...bookingInclude, payment: true },
    });
    const same = open.find((b) => b.tripId === input.tripId && sameSeats(b.seats.map((s) => s.seatNumber), input.seatNumbers));
    if (same?.payment) {
      if (!same.payment.pidx) throw new ApiError(409, "This payment is already being prepared. Please wait a moment.");
      if (same.payment.status === "INITIATED" && same.payment.environment === environment && same.payment.expiresAt! > inMs(MIN_RESUME)) {
        return { booking: same, payment: same.payment, reused: true };
      }
      throw new ApiError(409, "Your previous payment for these seats is still being checked. See My Tickets.");
    }
    if (open.length >= MAX_OPEN_CHECKOUTS) throw new ApiError(429, "You have unfinished payments. Complete or cancel them in My Tickets first.");

    const created = await createBooking(tx, input, { userId, status: "PENDING", paymentMethod: "KHALTI", holdExpiresAt: inMs(5 * MINUTE) });
    if (created.totalAmount < 10) throw new ApiError(400, "Khalti needs a total of at least Rs 10");
    const row = await tx.gatewayPayment.create({
      data: {
        bookingId: created.id,
        environment,
        purchaseOrderId: `SMM-${created.id}`,
        amount: created.totalAmount * 100,
        seats: created.seats,
        client: input.client,
        nextCheckAt: inMs(2 * MINUTE),
      },
    });
    await recordEvent(tx, { bookingId: created.id, paymentId: row.id, action: "CHECKOUT_CREATED", detail: { amount: row.amount, environment } });
    return { booking: created, payment: row, reused: false };
  }).catch(seatConflict);
  if (reused) return checkoutView(booking, payment);
  await broadcastSeats(booking.tripId);

  let session;
  try {
    session = await initiatePayment(
      { environment, secret: config.secretFor(environment).value },
      {
        return_url: config.returnUrl,
        website_url: config.websiteUrl,
        amount: payment.amount,
        purchase_order_id: payment.purchaseOrderId,
        purchase_order_name: "Salyan Mini Micro Ticket",
        customer_info: { name: booking.passengerName, phone: booking.passengerPhone, ...(user.email && { email: user.email }) },
      },
    );
  } catch (err) {
    if (!(err instanceof KhaltiError)) throw err;
    // Nobody received a payment link, so nothing can be paid: the seats are free again.
    console.error(`Khalti checkout failed (${environment}, ${err.kind}): ${err.message}`);
    await failUnopened(payment.id, err.message);
    throw new ApiError(502, "Khalti could not start the payment. You have not been charged. Please try again.");
  }

  const holdExpiresAt = new Date(session.expires_at.getTime() + EXPIRY_GRACE);
  const opened = await inTransaction(async (tx) => {
    await lockTrip(tx, booking.tripId);
    // Lost only if the worker gave up on this checkout meanwhile.
    const { count } = await tx.gatewayPayment.updateMany({
      where: { id: payment.id, status: "CREATED" },
      data: { status: "INITIATED", pidx: session.pidx, paymentUrl: session.payment_url, expiresAt: session.expires_at, nextCheckAt: inMs(2 * MINUTE) },
    });
    if (!count) throw new ApiError(409, "The payment took too long to start. You have not been charged. Please try again.");
    await tx.booking.update({ where: { id: booking.id }, data: { holdExpiresAt } });
    await recordEvent(tx, { bookingId: booking.id, paymentId: payment.id, action: "CHECKOUT_OPENED", detail: { pidx: session.pidx, expiresAt: session.expires_at.toISOString() } });
    return tx.gatewayPayment.findUniqueOrThrow({ where: { id: payment.id } });
  });
  return checkoutView(booking, opened);
}

/** Ends a checkout that never got a payment link (gateway error, or the server stopped half way). */
async function failUnopened(paymentId: string, reason: string) {
  const { booking } = await prisma.gatewayPayment.findUniqueOrThrow({ where: { id: paymentId }, include: { booking: true } });
  const done = await inTransaction(async (tx) => {
    await lockTrip(tx, booking.tripId);
    const { count } = await tx.gatewayPayment.updateMany({
      where: { id: paymentId, status: "CREATED" },
      data: { status: "FAILED", nextCheckAt: null, autoReleasedAt: new Date() },
    });
    if (!count) return false;
    await releaseBooking(tx, booking.id, "Payment could not be started");
    await recordEvent(tx, { bookingId: booking.id, paymentId, action: "CHECKOUT_FAILED", detail: { reason } });
    return true;
  });
  if (done) await broadcastSeats(booking.tripId);
}

// ---------- Verification ----------

/**
 * Asks Khalti for the state of a payment and applies it. This is the only code
 * that can mark a Khalti booking as paid. Safe to call any number of times and
 * in parallel: the trip row lock serialises callers and finished payments are left alone.
 */
export async function syncPayment(paymentId: string, actor: Actor = null) {
  const payment = await prisma.gatewayPayment.findUnique({ where: { id: paymentId }, include: { booking: true } });
  if (!payment) throw new ApiError(404, "Payment not found");
  if (!payment.pidx) return;
  const { tripId } = payment.booking;

  let result: Lookup;
  try {
    // Always the environment the payment was made in, whatever is selected now.
    const secret = (await loadPaymentConfig()).secretFor(payment.environment).value;
    if (!secret) throw new KhaltiError("auth", `No ${payment.environment} secret key is configured`);
    result = await lookupPayment({ environment: payment.environment, secret }, payment.pidx);
  } catch (err) {
    if (!(err instanceof KhaltiError)) throw err;
    const overdue = isOpen(payment.status) && payment.expiresAt! < inMs(-HOUR);
    // Seats stay held: without an answer from Khalti the passenger may have paid.
    await prisma.gatewayPayment.updateMany({
      where: { id: paymentId, status: payment.status },
      data: { lastCheckedAt: new Date(), nextCheckAt: inMs((overdue ? 30 : 2) * MINUTE), ...(overdue && { needsReview: true, reviewReason: "CANNOT_VERIFY" }) },
    });
    if (actor) await recordEvent(prisma, { bookingId: payment.bookingId, paymentId, action: "VERIFY_FAILED", actor, detail: { reason: err.message } });
    throw new ApiError(err.kind === "unreachable" ? 503 : 502, `Payment could not be verified: ${err.message}`);
  }

  const changed = await inTransaction(async (tx) => {
    await lockTrip(tx, tripId);
    const current = await tx.gatewayPayment.findUniqueOrThrow({ where: { id: paymentId }, include: { booking: true } });
    return applyLookup(tx, current, result, actor);
  });
  if (changed) await broadcastSeats(tripId);
}

type WithBooking = GatewayPayment & { booking: Booking };

/** Applies a gateway answer to a locked payment. Returns whether seats or booking changed. */
async function applyLookup(tx: Tx, p: WithBooking, result: Lookup, actor: Actor): Promise<boolean> {
  const { booking } = p;
  const now = new Date();
  const save = async (action: string, data: Prisma.GatewayPaymentUpdateInput, detail: Prisma.InputJsonObject = {}) => {
    const review = typeof data.reviewReason === "string" && data.reviewReason !== p.reviewReason;
    const status = data.status ?? p.status;
    await tx.gatewayPayment.update({ where: { id: p.id }, data: { lastCheckedAt: now, ...data } });
    // Only real changes and checks made by staff belong in the audit trail.
    if (status !== p.status || review || actor) {
      await recordEvent(tx, {
        bookingId: booking.id,
        paymentId: p.id,
        action,
        actor,
        detail: { from: p.status, to: String(status), gatewayStatus: result.rawStatus, ...(review && { review: String(data.reviewReason) }), ...detail },
      });
    }
  };
  const flag = (reviewReason: ReviewReason) => ({ needsReview: true, reviewReason });
  const settled = p.status === "COMPLETED" || p.status === "PARTIALLY_REFUNDED" || p.status === "REFUNDED";
  const lateCheck = p.expiresAt!.getTime() + LATE_WINDOW > now.getTime() ? inMs(6 * HOUR) : null;

  if (result.pidx !== p.pidx) {
    await save("VERIFY_REJECTED", { ...flag("IDENTIFIER_MISMATCH"), nextCheckAt: null });
    return false;
  }

  if (result.status === "REFUNDED") {
    if (p.status === "REFUNDED") return save("VERIFIED", { nextCheckAt: null }).then(() => false);
    await save("REFUNDED", {
      status: "REFUNDED",
      transactionId: p.transactionId ?? result.transactionId,
      needsReview: false,
      reviewReason: null,
      nextCheckAt: null,
    });
    if (booking.status !== "CANCELLED") await releaseBooking(tx, booking.id, "Payment refunded");
    await tx.booking.update({ where: { id: booking.id }, data: { paymentStatus: "REFUNDED" } });
    return true;
  }

  if (settled) {
    if (p.status === "COMPLETED" && result.status === "PARTIALLY_REFUNDED") {
      await save("PARTIALLY_REFUNDED", { status: "PARTIALLY_REFUNDED", ...flag("PARTIAL_REFUND"), nextCheckAt: null });
    } else if (p.status === "COMPLETED" && result.status !== "COMPLETED") {
      // A paid ticket is never taken away automatically.
      await save("VERIFIED", { ...flag("STATUS_REVERSED"), nextCheckAt: null });
    } else {
      // Khalti still reports it as paid, so an earlier refund request can be repeated.
      const stale = p.refundRequestedAt && p.refundRequestedAt < inMs(-EXPIRY_GRACE);
      await save("VERIFIED", { nextCheckAt: null, ...(stale && { refundRequestedAt: null }) });
    }
    return false;
  }

  if (result.status === "COMPLETED" || result.status === "PARTIALLY_REFUNDED") {
    if (result.amount !== p.amount || !result.transactionId) {
      await save("VERIFY_REJECTED", { ...flag("AMOUNT_MISMATCH"), nextCheckAt: null }, { expected: p.amount, received: result.amount });
      return false;
    }
    const trip = await tx.trip.findUniqueOrThrow({ where: { id: booking.tripId } });
    let review: ReviewReason | null = result.status === "PARTIALLY_REFUNDED" ? "PARTIAL_REFUND" : null;
    let confirmed = booking.status === "PENDING" && trip.status !== "CANCELLED";
    if (booking.status === "PENDING" && !confirmed) {
      await releaseBooking(tx, booking.id, "Trip was cancelled");
      review = "REFUND_DUE";
    } else if (booking.status === "CANCELLED") {
      // Paid after the seats were released: take them back only if they are still free.
      if (!p.autoReleasedAt) review = "PAID_AFTER_CANCEL";
      else if (await restoreSeats(tx, booking, p.seats as SeatRef[])) confirmed = true;
      else review = "SEATS_UNAVAILABLE";
    }
    await tx.booking.update({
      where: { id: booking.id },
      data: {
        paymentStatus: "PAID",
        paymentMethod: "KHALTI",
        paymentRef: result.transactionId,
        paidAt: now,
        holdExpiresAt: null,
        ...(confirmed && { status: "CONFIRMED", cancelledAt: null, cancelReason: null }),
      },
    });
    await save(
      "PAID",
      { status: result.status, transactionId: result.transactionId, needsReview: !!review, reviewReason: review, nextCheckAt: null, autoReleasedAt: null },
      { transactionId: result.transactionId, ticketConfirmed: confirmed },
    );
    return true;
  }

  if (result.status === "EXPIRED" || result.status === "CANCELED" || result.status === "FAILED") {
    const release = booking.status === "PENDING";
    await save(result.status, {
      status: result.status,
      needsReview: false,
      reviewReason: null,
      nextCheckAt: lateCheck,
      ...(release && { autoReleasedAt: now }),
    });
    if (release) {
      const reason = { EXPIRED: "Payment time expired", CANCELED: "Payment cancelled by passenger", FAILED: "Payment failed" }[result.status];
      await releaseBooking(tx, booking.id, reason);
    }
    return release;
  }

  // Initiated, Pending or something new: never paid. A finished attempt is not reopened by a stale answer.
  if (!isOpen(p.status)) return save("VERIFIED", { nextCheckAt: lateCheck }).then(() => false);
  const overdue = p.expiresAt! < inMs(-EXPIRY_GRACE);
  if (result.status === "INITIATED") {
    const release = overdue && booking.status === "PENDING";
    if (release) await releaseBooking(tx, booking.id, "Payment time expired");
    await save(release ? "HOLD_EXPIRED" : "VERIFIED", {
      status: "INITIATED",
      nextCheckAt: overdue ? lateCheck : inMs(2 * MINUTE),
      ...(release && { autoReleasedAt: now }),
    });
    return release;
  }
  // Money may be in flight: keep the seats and let staff decide if it does not settle.
  const review = result.status === "UNKNOWN" ? flag("UNKNOWN_STATUS") : p.expiresAt! < inMs(-HOUR) ? flag("STUCK_PENDING") : {};
  await save("VERIFIED", { status: result.status, nextCheckAt: inMs((overdue ? 30 : 2) * MINUTE), ...review });
  return false;
}

/** Verifies, but not more than once every few seconds, and keeps the last known state if Khalti is down. */
export async function refreshPayment(payment: GatewayPayment) {
  const recent = payment.lastCheckedAt && payment.lastCheckedAt > inMs(-3000);
  const worthChecking = payment.pidx && !recent && (isOpen(payment.status) || ["EXPIRED", "CANCELED", "FAILED"].includes(payment.status));
  if (!worthChecking) return true;
  try {
    await syncPayment(payment.id);
    return true;
  } catch (err) {
    if (err instanceof ApiError) return false;
    throw err;
  }
}

// ---------- Cancelling ----------

/** Cancels any booking. Seats of an unfinished checkout are only freed after Khalti says it is unpaid. */
export async function cancelBooking(id: string, opts: { reason: string; actor: Actor; staff: boolean }) {
  const before = await prisma.booking.findUniqueOrThrow({ where: { id }, include: { payment: true } });
  if (before.payment && before.status === "PENDING") {
    if (!before.payment.pidx) throw new ApiError(409, "This payment is still being prepared. Try again in a moment.");
    await syncPayment(before.payment.id, opts.staff ? opts.actor : null).catch((err) => {
      throw err instanceof ApiError ? new ApiError(503, "Khalti could not be reached to check this payment. Please try again shortly.") : err;
    });
  }
  const { booking, changed } = await inTransaction(async (tx) => {
    await lockTrip(tx, before.tripId);
    const now = await tx.booking.findUniqueOrThrow({ where: { id }, include: { ...bookingInclude, payment: true } });
    const { payment, ...current } = now;
    if (before.status === "PENDING" && now.status === "CONFIRMED") throw new ApiError(409, "Your payment went through and the booking is confirmed.");
    if (now.status === "CANCELLED") return { booking: current, changed: false };
    if (now.status === "PENDING" && payment && payment.status !== "INITIATED" && !opts.staff) {
      throw new ApiError(409, "Khalti is still processing this payment. Please wait for the result.");
    }
    const released = await releaseBooking(tx, id, opts.reason);
    const refundDue = payment?.status === "COMPLETED";
    if (refundDue) await tx.gatewayPayment.update({ where: { id: payment.id }, data: { needsReview: true, reviewReason: "REFUND_DUE" } });
    await recordEvent(tx, { bookingId: id, paymentId: payment?.id, action: "BOOKING_CANCELLED", actor: opts.actor, detail: { reason: opts.reason, refundDue } });
    return { booking: released, changed: true };
  });
  if (changed) await broadcastSeats(before.tripId);
  return booking;
}

// ---------- Refunds and review ----------

/** Full refund through Khalti. The result is taken from a lookup, not from the refund call. */
export async function refund(paymentId: string, input: { reason: string; mobile?: string }, actor: { id: string }) {
  const payment = await prisma.gatewayPayment.findUnique({ where: { id: paymentId }, include: { booking: true } });
  if (!payment) throw new ApiError(404, "Payment not found");
  if (payment.status !== "COMPLETED" || !payment.transactionId) throw new ApiError(400, "Only completed Khalti payments can be refunded");
  const secret = (await loadPaymentConfig()).secretFor(payment.environment).value;
  if (!secret) throw new ApiError(400, `No ${payment.environment} secret key is configured`);

  await prisma.$transaction(async (tx) => {
    // Claims the refund, so a double click or a second administrator cannot send it twice.
    const { count } = await tx.gatewayPayment.updateMany({
      where: { id: paymentId, status: "COMPLETED", refundRequestedAt: null },
      data: { refundRequestedAt: new Date(), nextCheckAt: inMs(2 * MINUTE) },
    });
    if (!count) throw new ApiError(409, "A refund was already requested. Verify the payment to see its result.");
    await recordEvent(tx, { bookingId: payment.bookingId, paymentId, action: "REFUND_REQUESTED", actor, detail: { amount: payment.amount, reason: input.reason } });
  });

  let failure: KhaltiError | null = null;
  try {
    await refundPayment({ environment: payment.environment, secret }, payment.transactionId, input.mobile);
  } catch (err) {
    if (!(err instanceof KhaltiError)) throw err;
    failure = err;
    // A definite "no" can be retried; after a timeout the claim stays until a lookup settles it.
    if (err.kind !== "unreachable") await prisma.gatewayPayment.update({ where: { id: paymentId }, data: { refundRequestedAt: null } });
    await recordEvent(prisma, { bookingId: payment.bookingId, paymentId, action: "REFUND_FAILED", actor, detail: { reason: err.message, kind: err.kind } });
  }
  await syncPayment(paymentId, actor).catch((err) => {
    if (!(err instanceof ApiError)) throw err;
  });
  const { status } = await prisma.gatewayPayment.findUniqueOrThrow({ where: { id: paymentId } });
  if (status !== "REFUNDED" && failure) {
    throw new ApiError(502, failure.kind === "unreachable" ? "Khalti did not answer. Verify the payment before trying again." : `Khalti refused the refund: ${failure.message}`);
  }
}

/** Closes a flagged payment after staff dealt with it. Never changes whether it counts as paid. */
export async function resolveReview(paymentId: string, note: string, actor: { id: string }) {
  await prisma.$transaction(async (tx) => {
    const payment = await tx.gatewayPayment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new ApiError(404, "Payment not found");
    if (!payment.needsReview) throw new ApiError(400, "This payment is not waiting for review");
    await tx.gatewayPayment.update({ where: { id: paymentId }, data: { needsReview: false } });
    await recordEvent(tx, { bookingId: payment.bookingId, paymentId, action: "REVIEW_CLOSED", actor, detail: { reason: payment.reviewReason, note } });
  });
}

// ---------- Views ----------

export type PaymentState = "PAID" | "WAITING" | "PROCESSING" | "FAILED" | "CANCELED" | "EXPIRED" | "REVIEW" | "REFUNDED";

export function paymentState(booking: Pick<Booking, "status">, payment: Pick<GatewayPayment, "status">): PaymentState {
  switch (payment.status) {
    case "COMPLETED":
    case "PARTIALLY_REFUNDED":
      return booking.status === "CONFIRMED" ? "PAID" : "REVIEW";
    case "REFUNDED":
    case "FAILED":
    case "CANCELED":
    case "EXPIRED":
      return payment.status;
    case "PENDING":
    case "UNKNOWN":
      return "PROCESSING";
    default:
      return booking.status === "CANCELLED" ? "CANCELED" : "WAITING";
  }
}

/** Safe for the browser and the app: no key, no gateway response, no internal ids. */
export function checkoutView(
  booking: Pick<Booking, "id" | "status" | "totalAmount" | "tripId"> & { trip: { departureAt: Date; route: { origin: string; destination: string } } },
  payment: GatewayPayment,
) {
  const state = paymentState(booking, payment);
  const canPay = state === "WAITING" && !!payment.expiresAt && payment.expiresAt > new Date();
  return {
    bookingId: booking.id,
    tripId: booking.tripId,
    state,
    amount: booking.totalAmount,
    paymentUrl: canPay ? payment.paymentUrl : null,
    expiresAt: payment.expiresAt,
    client: payment.client,
    sandbox: payment.environment === "sandbox",
    seats: (payment.seats as SeatRef[]).map((s) => s.seatLabel ?? String(s.seatNumber)),
    trip: { departureAt: booking.trip.departureAt, origin: booking.trip.route.origin, destination: booking.trip.route.destination },
  };
}

// ---------- Background work ----------

/** Releases cash bookings that passed the configured limit without being paid. */
async function expireCash() {
  const now = new Date();
  const due = await prisma.booking.findMany({
    where: { status: "CONFIRMED", paymentStatus: "UNPAID", paymentMethod: "CASH", holdExpiresAt: { lte: now }, trip: { departureAt: { gt: now } } },
    select: { id: true, tripId: true },
    take: 50,
  });
  for (const { id, tripId } of due) {
    const released = await inTransaction(async (tx) => {
      await lockTrip(tx, tripId);
      const booking = await tx.booking.findUniqueOrThrow({ where: { id } });
      // Paid, cancelled or extended while waiting for the lock.
      if (booking.status !== "CONFIRMED" || booking.paymentStatus !== "UNPAID" || !booking.holdExpiresAt || booking.holdExpiresAt > now) return false;
      await releaseBooking(tx, id, "Cash was not paid in time");
      await recordEvent(tx, { bookingId: id, action: "CASH_EXPIRED" });
      return true;
    });
    if (released) await broadcastSeats(tripId);
  }
}

/** One pass of reconciliation. All state is in the database, so a restart loses nothing. */
export async function runPaymentWorker() {
  const due = await prisma.gatewayPayment.findMany({ where: { nextCheckAt: { lte: new Date() } }, orderBy: { nextCheckAt: "asc" }, take: 25 });
  for (const payment of due) {
    try {
      if (payment.pidx) await syncPayment(payment.id);
      else await failUnopened(payment.id, "The server stopped before Khalti answered");
    } catch (err) {
      // Expected gateway trouble is already scheduled for another try.
      if (!(err instanceof ApiError)) console.error("Payment check failed", payment.id, err);
    }
  }
  await expireCash();
  return due.length;
}

export function startPaymentWorker() {
  let busy = false;
  const run = async () => {
    if (busy) return;
    busy = true;
    await runPaymentWorker().catch((err) => console.error("Payment worker failed", err));
    busy = false;
  };
  const timer = setInterval(run, 30_000);
  void run();
  return () => clearInterval(timer);
}

