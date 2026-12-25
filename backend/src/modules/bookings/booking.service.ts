import { z } from "zod";
import { Prisma, type BookingStatus, type PaymentMethod } from "../../generated/prisma/client";
import { generateTicketCode } from "../../utils/generate-ticket";
import { ApiError } from "../../utils/response";
import { nepaliPhone } from "../auth/auth.validation";
import { lockTrip, tripLayout, type Tx } from "../vehicles/layout.service";
import { labelOf, sellableSeats } from "../vehicles/seat-layout";

const MAX_SEATS_PER_BOOKING = 6;

/** Prices are never accepted from clients; unknown fields such as an amount are dropped. */
export const createBookingSchema = z.object({
  tripId: z.string().min(1),
  seatNumbers: z
    .array(z.number().int().positive())
    .min(1, "Choose at least one seat")
    .max(MAX_SEATS_PER_BOOKING, `At most ${MAX_SEATS_PER_BOOKING} seats per booking`)
    .refine((s) => new Set(s).size === s.length, "Duplicate seat numbers"),
  passengerName: z.string().trim().min(2).max(100),
  passengerPhone: nepaliPhone,
});
export type BookingInput = z.infer<typeof createBookingSchema>;

export const bookingInclude = {
  seats: { select: { seatNumber: true, seatLabel: true }, orderBy: { seatNumber: "asc" } },
  trip: {
    include: {
      route: true,
      vehicle: { select: { plateNumber: true, name: true, type: true, driverName: true, driverPhone: true } },
    },
  },
} as const;

type SeatRef = { seatNumber: number; seatLabel?: string | null };

/** Trip of a locked row whose seats may be sold right now; throws a readable error otherwise. */
export async function assertSeatsSellable(tx: Tx, tripId: string, seatNumbers: number[]) {
  const trip = await tx.trip.findUnique({
    where: { id: tripId },
    include: { vehicle: true, seatLayout: true, seatMarks: { where: { seatNumber: { in: seatNumbers } } } },
  });
  if (!trip) throw new ApiError(404, "Trip not found");
  if (trip.status !== "SCHEDULED" || trip.departureAt <= new Date()) {
    throw new ApiError(400, "This trip is no longer open for booking");
  }
  const seats = new Map(sellableSeats(tripLayout(trip)).map((s) => [s.number, s]));
  const invalid = seatNumbers.filter((n) => !seats.has(n));
  if (invalid.length) throw new ApiError(400, `Seat(s) ${invalid.join(", ")} cannot be booked on this vehicle`);
  if (trip.seatMarks.length) {
    const labels = trip.seatMarks.map((m) => labelOf(seats.get(m.seatNumber)!));
    throw new ApiError(409, `Seat(s) ${labels.join(", ")} are not available. Please pick again.`);
  }
  return { trip, seats };
}

/** Creates a booking and occupies its seats. The price always comes from the trip. */
export async function createBooking(
  tx: Tx,
  input: BookingInput,
  opts: { userId: string; status: BookingStatus; paymentMethod: PaymentMethod; holdExpiresAt?: Date | null },
) {
  // Serialises with other bookings, seat marks, layout changes and payments on this trip.
  await lockTrip(tx, input.tripId);
  const { trip, seats } = await assertSeatsSellable(tx, input.tripId, input.seatNumbers);
  return tx.booking.create({
    data: {
      ticketCode: generateTicketCode(),
      tripId: trip.id,
      userId: opts.userId,
      passengerName: input.passengerName,
      passengerPhone: input.passengerPhone,
      totalAmount: trip.fare * input.seatNumbers.length,
      status: opts.status,
      paymentMethod: opts.paymentMethod,
      holdExpiresAt: opts.holdExpiresAt,
      seats: {
        create: input.seatNumbers.map((seatNumber) => ({ seatNumber, tripId: trip.id, seatLabel: seats.get(seatNumber)!.label })),
      },
    },
    include: bookingInclude,
  });
}

/** Cancels a booking of a locked trip and frees its seats. */
export async function releaseBooking(tx: Tx, bookingId: string, reason: string) {
  await tx.bookingSeat.deleteMany({ where: { bookingId } });
  return tx.booking.update({
    where: { id: bookingId },
    data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason, holdExpiresAt: null },
    include: bookingInclude,
  });
}

/** Gives a released booking its seats back, or returns false if any of them can no longer be sold. */
export async function restoreSeats(tx: Tx, booking: { id: string; tripId: string }, wanted: SeatRef[]) {
  const numbers = wanted.map((s) => s.seatNumber);
  try {
    const { seats } = await assertSeatsSellable(tx, booking.tripId, numbers);
    // A relabelled seat is a different seat to the passenger.
    if (wanted.some((s) => (seats.get(s.seatNumber)!.label ?? null) !== (s.seatLabel ?? null))) return false;
  } catch (err) {
    if (err instanceof ApiError) return false;
    throw err;
  }
  if (await tx.bookingSeat.count({ where: { tripId: booking.tripId, seatNumber: { in: numbers } } })) return false;
  await tx.bookingSeat.createMany({
    data: wanted.map((s) => ({ bookingId: booking.id, tripId: booking.tripId, seatNumber: s.seatNumber, seatLabel: s.seatLabel })),
  });
  return true;
}

/** Unique (tripId, seatNumber) violated: someone else took a seat first. */
export function seatConflict(err: unknown): never {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    throw new ApiError(409, "One or more of those seats were just booked. Please pick again.");
  }
  throw err;
}
