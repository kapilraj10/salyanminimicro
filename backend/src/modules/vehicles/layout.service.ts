import { isDeepStrictEqual } from "node:util";
import { prisma } from "../../config/database";
import type { Prisma, SeatLayout as LayoutRow } from "../../generated/prisma/client";
import { ApiError } from "../../utils/response";
import { labelOf, layoutConflicts, passengerSeats, presetLayout, sellableSeats, type SeatLayout } from "./seat-layout";

export type Tx = Prisma.TransactionClient;

/**
 * Lock order is vehicle, then trips. Every change to a trip's seats or layout
 * holds the trip row lock, so bookings, marks and layout edits cannot interleave.
 */
export const lockVehicle = (tx: Tx, id: string) => tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${id} FOR UPDATE`;
export const lockTrip = (tx: Tx, id: string) => tx.$queryRaw`SELECT id FROM "Trip" WHERE id = ${id} FOR UPDATE`;
export const inTransaction = <T>(fn: (tx: Tx) => Promise<T>) => prisma.$transaction(fn, { maxWait: 10_000, timeout: 20_000 });

type WithLayout = { seatLayout: LayoutRow | null };
/** The layout a trip is sold with; rows older than this feature use the capacity preset. */
export const tripLayout = (trip: WithLayout & { vehicle: { seatCapacity: number } }) =>
  (trip.seatLayout?.layout as SeatLayout | undefined) ?? presetLayout(trip.vehicle.seatCapacity);

/** Vehicle as sent to clients: the layout document plus its version. */
export function presentVehicle<T extends WithLayout & { seatCapacity: number }>(vehicle: T) {
  return {
    ...vehicle,
    seatLayout: (vehicle.seatLayout?.layout as SeatLayout | undefined) ?? presetLayout(vehicle.seatCapacity),
    // The preset becomes version 1 the first time it is stored.
    layoutVersion: vehicle.seatLayout?.version ?? 1,
  };
}

function addVersion(tx: Tx, vehicleId: string, version: number, layout: SeatLayout, createdById?: string) {
  return tx.seatLayout.create({
    data: { vehicleId, version, layout: layout as unknown as Prisma.InputJsonValue, capacity: sellableSeats(layout).length, createdById },
  });
}

/**
 * Current layout row of a locked vehicle. The first call stores the preset as
 * version 1 and pins every existing trip to it before anything can change.
 */
export async function currentLayout(tx: Tx, vehicleId: string): Promise<LayoutRow> {
  const vehicle = await tx.vehicle.findUniqueOrThrow({ where: { id: vehicleId }, include: { seatLayout: true } });
  if (vehicle.seatLayout) return vehicle.seatLayout;
  const row = await addVersion(tx, vehicleId, 1, presetLayout(vehicle.seatCapacity));
  await tx.vehicle.update({ where: { id: vehicleId }, data: { seatLayoutId: row.id } });
  await tx.trip.updateMany({ where: { vehicleId, seatLayoutId: null }, data: { seatLayoutId: row.id } });
  return row;
}

/** Seats of a locked trip that are booked or marked, with the label people were given. */
export async function occupiedSeats(tx: Tx, tripId: string) {
  const trip = await tx.trip.findUniqueOrThrow({
    where: { id: tripId },
    include: { vehicle: true, seatLayout: true, seats: true, seatMarks: true },
  });
  const labels = new Map(passengerSeats(tripLayout(trip)).map((s) => [s.number, labelOf(s)]));
  const held = trip.seatMarks.filter((m) => m.mark !== "UNAVAILABLE");
  return [
    ...trip.seats.map((s) => ({ seatNumber: s.seatNumber, label: s.seatLabel ?? String(s.seatNumber) })),
    ...held.map((m) => ({ seatNumber: m.seatNumber, label: labels.get(m.seatNumber) ?? String(m.seatNumber) })),
  ];
}

/** Points a locked trip at a layout; marks for seats that are no longer sold are dropped. */
export async function applyLayout(tx: Tx, tripId: string, row: LayoutRow) {
  const sold = sellableSeats(row.layout as unknown as SeatLayout).map((s) => s.number);
  await tx.tripSeatMark.deleteMany({ where: { tripId, mark: "UNAVAILABLE", seatNumber: { notIn: sold } } });
  await tx.trip.update({ where: { id: tripId }, data: { seatLayoutId: row.id } });
}

export type LayoutSync = { updated: string[]; kept: { tripId: string; departureAt: Date; seats: string[] }[] };

/**
 * Saves a layout as a new version and moves future scheduled trips to it. A
 * trip whose booked or held seats would change keeps its current snapshot.
 */
export async function saveLayout(tx: Tx, vehicleId: string, layout: SeatLayout, opts: { baseVersion?: number; userId?: string }) {
  await lockVehicle(tx, vehicleId);
  const before = await tx.vehicle.findUnique({ where: { id: vehicleId }, include: { seatLayout: true } });
  if (!before) throw new ApiError(404, "Vehicle not found");
  if (opts.baseVersion !== undefined && opts.baseVersion !== (before.seatLayout?.version ?? 1)) {
    throw new ApiError(409, "This seat layout was changed by someone else. Close the form and open it again.");
  }
  let row = await currentLayout(tx, vehicleId);
  if (!isDeepStrictEqual(row.layout, layout)) {
    row = await addVersion(tx, vehicleId, row.version + 1, layout, opts.userId);
    await tx.vehicle.update({ where: { id: vehicleId }, data: { seatLayoutId: row.id, seatCapacity: row.capacity } });
  }

  const sync: LayoutSync = { updated: [], kept: [] };
  const trips = await tx.trip.findMany({
    where: { vehicleId, status: "SCHEDULED", departureAt: { gt: new Date() }, OR: [{ seatLayoutId: null }, { seatLayoutId: { not: row.id } }] },
    orderBy: { id: "asc" },
    select: { id: true },
  });
  for (const { id } of trips) {
    await lockTrip(tx, id);
    // Re-read under the lock: it may have departed or changed vehicle meanwhile.
    const trip = await tx.trip.findUniqueOrThrow({ where: { id } });
    if (trip.vehicleId !== vehicleId || trip.status !== "SCHEDULED") continue;
    const seats = layoutConflicts(await occupiedSeats(tx, id), layout);
    if (seats.length) {
      sync.kept.push({ tripId: id, departureAt: trip.departureAt, seats });
    } else {
      await applyLayout(tx, id, row);
      sync.updated.push(id);
    }
  }
  return sync;
}
