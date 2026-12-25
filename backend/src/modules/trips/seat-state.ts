import { prisma } from "../../config/database";
import type { BookingStatus, SeatLayout as LayoutRow, SeatMark } from "../../generated/prisma/client";
import { emitSeatUpdate } from "../../sockets/seat.socket";
import { tripLayout } from "../vehicles/layout.service";

export const seatStateInclude = {
  vehicle: { select: { id: true, plateNumber: true, name: true, type: true, seatCapacity: true, isAC: true } },
  seatLayout: true,
  seats: { select: { seatNumber: true, booking: { select: { status: true } } }, orderBy: { seatNumber: "asc" } },
  seatMarks: { select: { seatNumber: true, mark: true }, orderBy: { seatNumber: "asc" } },
} as const;

type SeatStateInput = {
  vehicle: { seatCapacity: number };
  seatLayout: LayoutRow | null;
  seats: { seatNumber: number; booking: { status: BookingStatus } }[];
  seatMarks: { seatNumber: number; mark: SeatMark }[];
};

/** Occupancy of one trip. Seats blocked by the layout itself are flagged inside seatLayout. */
export function seatState(trip: SeatStateInput) {
  const marked = (mark: SeatMark) => trip.seatMarks.filter((m) => m.mark === mark).map((m) => m.seatNumber);
  /** Seats of an unfinished checkout are held, not sold: others see them as reserved. */
  const seatsOf = (held: boolean) => trip.seats.filter((s) => (s.booking.status === "PENDING") === held).map((s) => s.seatNumber);
  const capacity = trip.seatLayout?.capacity ?? trip.vehicle.seatCapacity;
  return {
    bookedSeats: seatsOf(false),
    reservedSeats: [...marked("RESERVED"), ...seatsOf(true)].sort((a, b) => a - b),
    packedSeats: marked("PACKED"),
    unavailableSeats: marked("UNAVAILABLE"),
    bookedCount: trip.seats.length,
    availableSeats: Math.max(0, capacity - trip.seats.length - trip.seatMarks.length),
    layoutVersion: trip.seatLayout?.version ?? 1,
  };
}

/** A trip with its layout snapshot and seat occupancy. */
export function presentTripSeats<T extends SeatStateInput>(trip: T) {
  const { seats: _seats, seatMarks: _marks, seatLayout, vehicle, ...rest } = trip;
  return {
    ...rest,
    vehicle: { ...vehicle, seatCapacity: seatLayout?.capacity ?? vehicle.seatCapacity } as T["vehicle"],
    seatLayout: tripLayout(trip),
    ...seatState(trip),
  };
}

export async function broadcastSeats(tripId: string) {
  const trip = await prisma.trip.findUnique({ where: { id: tripId }, include: seatStateInclude });
  if (trip) emitSeatUpdate(tripId, seatState(trip));
}
