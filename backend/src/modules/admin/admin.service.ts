import { prisma } from "../../config/database";

const DAY = 86_400_000;
/** Nepal is UTC+05:45. All "day" buckets are Nepal calendar days. */
const NPT_OFFSET = (5 * 60 + 45) * 60_000;

function nepalYmd(d: Date) {
  return new Date(d.getTime() + NPT_OFFSET).toISOString().slice(0, 10);
}
function startOfNepalDay(ymd: string) {
  return new Date(`${ymd}T00:00:00+05:45`);
}
function startOfNepalMonth(d: Date, monthOffset = 0) {
  const local = new Date(d.getTime() + NPT_OFFSET);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth() + monthOffset;
  const first = new Date(Date.UTC(y, m, 1));
  return startOfNepalDay(first.toISOString().slice(0, 10));
}

/** Checkouts that were never paid are left out of the cancellation figures below. */
type DailyRow = { day: string; bookings: number; seats: number; revenue: number; cancelled: number };

/** Bookings per Nepal day (by booking time) between two instants, gaps filled with zeros. */
async function dailySeries(from: Date, to: Date): Promise<DailyRow[]> {
  const rows = await prisma.$queryRaw<
    { day: string; bookings: bigint; seats: bigint; revenue: bigint | null; cancelled: bigint }[]
  >`
    SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kathmandu', 'YYYY-MM-DD') AS day,
           COUNT(*) FILTER (WHERE status = 'CONFIRMED') AS bookings,
           COALESCE(SUM((SELECT COUNT(*) FROM "BookingSeat" s WHERE s."bookingId" = b.id)) FILTER (WHERE status = 'CONFIRMED'), 0) AS seats,
           COALESCE(SUM("totalAmount") FILTER (WHERE status = 'CONFIRMED'), 0) AS revenue,
           COUNT(*) FILTER (WHERE status = 'CANCELLED' AND NOT ("paymentMethod" IS NOT DISTINCT FROM 'KHALTI' AND "paidAt" IS NULL)) AS cancelled
    FROM "Booking" b
    WHERE "createdAt" >= ${from} AND "createdAt" < ${to}
    GROUP BY 1 ORDER BY 1`;
  const map = new Map(rows.map((r) => [r.day, r]));
  const out: DailyRow[] = [];
  for (let t = startOfNepalDay(nepalYmd(from)).getTime(); t < to.getTime(); t += DAY) {
    const day = nepalYmd(new Date(t));
    const r = map.get(day);
    out.push({
      day,
      bookings: Number(r?.bookings ?? 0),
      seats: Number(r?.seats ?? 0),
      revenue: Number(r?.revenue ?? 0),
      cancelled: Number(r?.cancelled ?? 0),
    });
  }
  return out;
}

export async function dashboardStats() {
  const now = new Date();
  const todayStart = startOfNepalDay(nepalYmd(now));
  const yesterdayStart = new Date(todayStart.getTime() - DAY);
  const monthStart = startOfNepalMonth(now);
  const lastMonthStart = startOfNepalMonth(now, -1);
  // A PENDING booking is an unfinished online payment, not a sale yet.
  const notCancelled = { status: "CONFIRMED" as const };

  const [
    totalBookings,
    todayBookings,
    yesterdayBookings,
    revenue,
    revenueThisMonth,
    revenueLastMonth,
    paidRevenue,
    activeTrips,
    vehicles,
    activeVehicles,
    seatsSold,
    customers,
    statusRaw,
    upcomingTrips,
    recentBookings,
    vehiclesOnTripsToday,
    trend,
  ] = await Promise.all([
    prisma.booking.count({ where: notCancelled }),
    prisma.booking.count({ where: { ...notCancelled, createdAt: { gte: todayStart } } }),
    prisma.booking.count({ where: { ...notCancelled, createdAt: { gte: yesterdayStart, lt: todayStart } } }),
    prisma.booking.aggregate({ where: notCancelled, _sum: { totalAmount: true } }),
    prisma.booking.aggregate({ where: { ...notCancelled, createdAt: { gte: monthStart } }, _sum: { totalAmount: true } }),
    prisma.booking.aggregate({ where: { ...notCancelled, createdAt: { gte: lastMonthStart, lt: monthStart } }, _sum: { totalAmount: true } }),
    prisma.booking.aggregate({ where: { paymentStatus: "PAID" }, _sum: { totalAmount: true } }),
    prisma.trip.count({ where: { OR: [{ status: "SCHEDULED", departureAt: { gte: now } }, { status: "DEPARTED" }] } }),
    prisma.vehicle.count(),
    prisma.vehicle.count({ where: { isActive: true } }),
    prisma.bookingSeat.count(),
    prisma.user.count({ where: { role: "CUSTOMER" } }),
    prisma.$queryRaw<{ status: string; count: bigint }[]>`
      SELECT CASE WHEN b.status = 'CONFIRMED' AND t."departureAt" < now() THEN 'COMPLETED' ELSE b.status::text END AS status,
             COUNT(*) AS count
      FROM "Booking" b JOIN "Trip" t ON t.id = b."tripId"
      WHERE NOT (b.status = 'CANCELLED' AND b."paymentMethod" IS NOT DISTINCT FROM 'KHALTI' AND b."paidAt" IS NULL) GROUP BY 1`,
    prisma.trip.findMany({
      where: { status: "SCHEDULED", departureAt: { gte: now } },
      orderBy: { departureAt: "asc" },
      take: 6,
      include: {
        route: true,
        vehicle: { select: { plateNumber: true, seatCapacity: true, type: true } },
        seatLayout: { select: { capacity: true } },
        _count: { select: { seats: true } },
      },
    }),
    prisma.booking.findMany({
      orderBy: { createdAt: "desc" },
      take: 6,
      include: { trip: { include: { route: true } }, seats: { select: { seatNumber: true } } },
    }),
    prisma.trip.findMany({
      where: { status: { in: ["SCHEDULED", "DEPARTED"] }, departureAt: { gte: todayStart, lt: new Date(todayStart.getTime() + DAY) } },
      select: { vehicleId: true },
      distinct: ["vehicleId"],
    }),
    dailySeries(new Date(todayStart.getTime() - 29 * DAY), new Date(todayStart.getTime() + DAY)),
  ]);

  const onTripToday = vehiclesOnTripsToday.length;

  return {
    cards: {
      totalBookings,
      todayBookings,
      yesterdayBookings,
      totalRevenue: revenue._sum.totalAmount ?? 0,
      paidRevenue: paidRevenue._sum.totalAmount ?? 0,
      revenueThisMonth: revenueThisMonth._sum.totalAmount ?? 0,
      revenueLastMonth: revenueLastMonth._sum.totalAmount ?? 0,
      activeTrips,
      totalVehicles: vehicles,
      activeVehicles,
      passengers: seatsSold,
      customers,
    },
    trend,
    statusDistribution: statusRaw.map((r) => ({ status: r.status, count: Number(r.count) })),
    upcomingTrips: upcomingTrips.map(({ _count, seatLayout, ...t }) => ({
      ...t,
      vehicle: { ...t.vehicle, seatCapacity: seatLayout?.capacity ?? t.vehicle.seatCapacity },
      bookedCount: _count.seats,
    })),
    recentBookings,
    vehicleAvailability: {
      onTripToday,
      available: Math.max(activeVehicles - onTripToday, 0),
      inactive: vehicles - activeVehicles,
    },
    activity: await recentActivity(),
  };
}

export type Activity = { type: "booking" | "cancel" | "payment" | "trip"; at: Date; title: string; detail: string; ref?: string };

export async function recentActivity(limit = 12): Promise<Activity[]> {
  const [created, cancelled, paid, trips] = await Promise.all([
    prisma.booking.findMany({ orderBy: { createdAt: "desc" }, take: limit, include: { trip: { include: { route: true } } } }),
    prisma.booking.findMany({ where: { cancelledAt: { not: null } }, orderBy: { cancelledAt: "desc" }, take: limit }),
    prisma.booking.findMany({ where: { paidAt: { not: null } }, orderBy: { paidAt: "desc" }, take: limit }),
    prisma.trip.findMany({ orderBy: { createdAt: "desc" }, take: limit, include: { route: true, vehicle: true } }),
  ]);
  const items: Activity[] = [
    ...created.map((b) => ({
      type: "booking" as const,
      at: b.createdAt,
      title: `${b.passengerName} booked ${b.ticketCode}`,
      detail: `${b.trip.route.origin} → ${b.trip.route.destination} · Rs ${b.totalAmount}`,
      ref: b.ticketCode,
    })),
    ...cancelled.map((b) => ({
      type: "cancel" as const,
      at: b.cancelledAt!,
      title: `${b.ticketCode} cancelled`,
      detail: b.cancelReason ?? "",
      ref: b.ticketCode,
    })),
    ...paid.map((b) => ({
      type: "payment" as const,
      at: b.paidAt!,
      title: `Payment received for ${b.ticketCode}`,
      detail: `Rs ${b.totalAmount} · ${b.paymentMethod ?? ""}`,
      ref: b.ticketCode,
    })),
    ...trips.map((t) => ({
      type: "trip" as const,
      at: t.createdAt,
      title: `Trip scheduled: ${t.route.origin} → ${t.route.destination}`,
      detail: `${t.vehicle.plateNumber} · departs ${t.departureAt.toISOString()}`,
    })),
  ];
  return items.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, limit);
}

export async function reports(fromYmd: string, toYmd: string) {
  const from = startOfNepalDay(fromYmd);
  const to = new Date(startOfNepalDay(toYmd).getTime() + DAY);
  const now = new Date();

  const [daily, monthlyRaw, routeRaw, vehicleRaw, paymentRaw] = await Promise.all([
    dailySeries(from, to),
    prisma.$queryRaw<{ month: string; bookings: bigint; revenue: bigint | null; cancelled: bigint }[]>`
      SELECT to_char(("createdAt" AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Kathmandu', 'YYYY-MM') AS month,
             COUNT(*) FILTER (WHERE status = 'CONFIRMED') AS bookings,
             COALESCE(SUM("totalAmount") FILTER (WHERE status = 'CONFIRMED'), 0) AS revenue,
             COUNT(*) FILTER (WHERE status = 'CANCELLED' AND NOT ("paymentMethod" IS NOT DISTINCT FROM 'KHALTI' AND "paidAt" IS NULL)) AS cancelled
      FROM "Booking" WHERE "createdAt" >= ${startOfNepalMonth(now, -11)}
      GROUP BY 1 ORDER BY 1`,
    // Route performance by trip departure date in range.
    prisma.$queryRaw<{ id: string; origin: string; destination: string; trips: bigint; bookings: bigint; seats: bigint; revenue: bigint | null }[]>`
      SELECT r.id, r.origin, r.destination,
             COUNT(DISTINCT t.id) AS trips,
             COUNT(DISTINCT b.id) FILTER (WHERE b.status = 'CONFIRMED') AS bookings,
             (SELECT COUNT(*) FROM "BookingSeat" s JOIN "Trip" t2 ON t2.id = s."tripId"
               WHERE t2."routeId" = r.id AND t2."departureAt" >= ${from} AND t2."departureAt" < ${to}) AS seats,
             COALESCE(SUM(b."totalAmount") FILTER (WHERE b.status = 'CONFIRMED'), 0) AS revenue
      FROM "Route" r
      LEFT JOIN "Trip" t ON t."routeId" = r.id AND t."departureAt" >= ${from} AND t."departureAt" < ${to}
      LEFT JOIN "Booking" b ON b."tripId" = t.id
      GROUP BY r.id ORDER BY revenue DESC`,
    prisma.$queryRaw<{ id: string; plateNumber: string; seatCapacity: number; trips: bigint; seats: bigint; capacity: bigint }[]>`
      SELECT v.id, v."plateNumber", v."seatCapacity",
             COUNT(DISTINCT t.id) FILTER (WHERE t.status <> 'CANCELLED') AS trips,
             COALESCE(SUM(COALESCE(l.capacity, v."seatCapacity")) FILTER (WHERE t.status <> 'CANCELLED'), 0) AS capacity,
             (SELECT COUNT(*) FROM "BookingSeat" s JOIN "Trip" t2 ON t2.id = s."tripId"
               WHERE t2."vehicleId" = v.id AND t2.status <> 'CANCELLED'
                 AND t2."departureAt" >= ${from} AND t2."departureAt" < ${to}) AS seats
      FROM "Vehicle" v
      LEFT JOIN "Trip" t ON t."vehicleId" = v.id AND t."departureAt" >= ${from} AND t."departureAt" < ${to}
      LEFT JOIN "SeatLayout" l ON l.id = t."seatLayoutId"
      GROUP BY v.id ORDER BY v."plateNumber"`,
    prisma.$queryRaw<{ paymentStatus: string; paymentMethod: string | null; count: bigint; amount: bigint | null }[]>`
      SELECT "paymentStatus", "paymentMethod", COUNT(*) AS count, COALESCE(SUM("totalAmount"), 0) AS amount
      FROM "Booking" WHERE "createdAt" >= ${from} AND "createdAt" < ${to} AND status = 'CONFIRMED'
      GROUP BY 1, 2 ORDER BY 1, 2`,
  ]);

  return {
    range: { from: fromYmd, to: toYmd },
    daily,
    monthly: monthlyRaw.map((m) => ({ month: m.month, bookings: Number(m.bookings), revenue: Number(m.revenue ?? 0), cancelled: Number(m.cancelled) })),
    routes: routeRaw.map((r) => ({ ...r, trips: Number(r.trips), bookings: Number(r.bookings), seats: Number(r.seats), revenue: Number(r.revenue ?? 0) })),
    vehicles: vehicleRaw.map((v) => {
      const trips = Number(v.trips);
      const seats = Number(v.seats);
      const capacity = Number(v.capacity);
      return { ...v, trips, seats, capacity, utilization: capacity ? Math.round((seats / capacity) * 1000) / 10 : 0 };
    }),
    payments: paymentRaw.map((p) => ({ ...p, count: Number(p.count), amount: Number(p.amount ?? 0) })),
  };
}

export { nepalYmd };
