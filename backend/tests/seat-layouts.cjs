// Run against an empty, migrated, disposable local database after npm run build.
const assert = require("node:assert/strict");
const { once } = require("node:events");
const dbUrl = new URL(process.env.DATABASE_URL);
assert.ok(
  process.env.NODE_ENV === "test" && ["127.0.0.1", "localhost"].includes(dbUrl.hostname) && dbUrl.pathname.endsWith("_seat_test"),
);
const { app } = require("../dist/src/app");
const { prisma: db } = require("../dist/src/config/database");
const { signToken } = require("../dist/src/utils/jwt");
const { presetLayout } = require("../dist/src/modules/vehicles/seat-layout");
const server = app.listen(0, "127.0.0.1");

const seat = (number, extra) => ({ type: "seat", number, ...extra });
const crew = { type: "conductor" };
/** `front` seats beside the driver, then rows of left + right, then a rear bench. */
function build(front, rows, left, right, rear, driverSide = "right") {
  let n = 0;
  const take = (count) => Array.from({ length: count }, () => seat(++n));
  const layout = { driverSide, front: take(front), rows: Array.from({ length: rows }, () => ({ seats: take(left + right), aisle: left })) };
  if (rear) layout.rows.push({ seats: take(rear), aisle: null });
  return layout;
}
const hours = (n) => new Date(Date.now() + n * 3600_000);

async function main() {
  await once(server, "listening");
  assert.equal(await db.user.count(), 0, "Use a fresh database");
  const [admin, counter, customer, driver, otherDriver] = await Promise.all(
    ["ADMIN", "COUNTER_STAFF", "CUSTOMER", "DRIVER", "DRIVER"].map((role, i) =>
      db.user.create({ data: { role, name: "Test " + i, phone: "980012300" + i, passwordHash: "unused" } }),
    ),
  );
  const raw = async (user, path, body, method = body ? "POST" : "GET") => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: { ...(user && { Authorization: "Bearer " + signToken({ sub: user.id, role: user.role }) }), ...(body && { "Content-Type": "application/json" }) },
      body: body && JSON.stringify(body),
    });
    return { status: r.status, body: await r.json() };
  };
  const api = async (user, path, body, expected = 200, method) => {
    const r = await raw(user, path, body, method);
    assert.equal(r.status, expected, `${path} ${JSON.stringify(r.body).slice(0, 300)}`);
    return expected < 400 ? r.body.data : r.body;
  };
  const patch = (user, path, body, expected) => api(user, path, body, expected, "PATCH");
  const mark = (trip, seatNumbers, status, expected, user = admin) => api(user, `/trips/${trip}/seats`, { seatNumbers, status }, expected, "PUT");
  const passenger = { passengerName: "Test Passenger", passengerPhone: "9812345678" };
  const book = (tripId, seatNumbers, expected = 201) => api(customer, "/bookings", { tripId, seatNumbers, ...passenger }, expected);
  const route = await db.route.create({ data: { origin: "a", destination: "b", durationMinutes: 60, baseFare: 100 } });
  const newTrip = (vehicleId, h = 24) => api(admin, "/trips", { routeId: route.id, vehicleId, departureAt: hours(h) }, 201);
  const trip = (id) => api(null, `/trips/${id}`);

  // --- Rows written before this feature: an 11-seat micro with sold seats and no stored layout.
  const micro = await db.vehicle.create({ data: { plateNumber: "OLD 11", seatCapacity: 11 } });
  const oldTrip = (h) => db.trip.create({ data: { routeId: route.id, vehicleId: micro.id, departureAt: hours(h), fare: 100 } });
  const [past, sold, empty] = [await oldTrip(-48), await oldTrip(24), await oldTrip(48)];
  const oldBooking = await db.booking.create({
    data: { ticketCode: "OLDCODE", tripId: sold.id, userId: customer.id, passengerName: "Old", passengerPhone: "9812345678", totalAmount: 200,
      seats: { create: [{ seatNumber: 1, tripId: sold.id }, { seatNumber: 11, tripId: sold.id }] } },
  });
  let view = await trip(sold.id);
  assert.deepEqual(view.seatLayout, presetLayout(11));
  assert.deepEqual([view.bookedSeats, view.availableSeats, view.vehicle.seatCapacity], [[1, 11], 9, 11]);
  await book(sold.id, [12], 400);
  assert.deepEqual((await book(sold.id, [2])).seats, [{ seatNumber: 2, seatLabel: null }]);
  console.log("PASS vehicles, trips and bookings from before the migration");

  // --- Permissions and validation.
  const custom = build(2, 3, 1, 2, 4);
  for (const user of [counter, customer, driver]) {
    await patch(user, `/vehicles/${micro.id}`, { seatLayout: custom }, 403);
    await mark(sold.id, [3], "RESERVED", 403, user);
  }
  await patch(null, `/vehicles/${micro.id}`, { seatLayout: custom }, 401);
  const invalid = async (change, message) => {
    const layout = structuredClone(custom);
    change(layout);
    const r = await patch(admin, `/vehicles/${micro.id}`, { seatLayout: layout }, 400);
    assert.match(JSON.stringify(r.errors), message);
  };
  await invalid((l) => (l.rows[0].seats[0].number = 1), /Seat number 1 is used more than once/);
  await invalid((l) => (l.rows[0].seats[0].label = "1"), /Seat label .*1.* is used more than once/);
  await invalid((l) => { l.rows[0].seats[0].label = "a1"; l.rows[1].seats[0].label = "A1"; }, /used more than once/);
  await invalid((l) => l.front.push(seat(99)), /At most 2 passenger seats/);
  await invalid((l) => { l.rows[0].seats[0] = crew; l.rows[1].seats[0] = crew; }, /one conductor/);
  await invalid((l) => (l.rows[0].aisle = 3), /walkway/);
  await invalid((l) => (l.rows[0].seats = [null, null]), /no seats/);
  await invalid((l) => (l.rows = []), /at least one passenger row/);
  await invalid((l) => [...l.front, ...l.rows.flatMap((r) => r.seats)].forEach((s) => (s.blocked = true)), /must be available/);
  assert.equal(await db.seatLayout.count(), 0);
  console.log("PASS permissions and layout validation");

  // --- Versioning: eligible trips move, sold seats keep their snapshot.
  const saved = await patch(admin, `/vehicles/${micro.id}`, { seatLayout: custom, layoutVersion: 1 });
  assert.deepEqual([saved.seatCapacity, saved.layoutVersion], [15, 2]);
  assert.equal(saved.layoutSync.kept.length + saved.layoutSync.updated.length, 2);
  // Seats 1, 2 and 11 still exist with the same labels, so both future trips move.
  assert.deepEqual((await trip(sold.id)).seatLayout, custom);
  assert.deepEqual((await trip(past.id)).seatLayout, presetLayout(11), "history keeps the old layout");
  await patch(admin, `/vehicles/${micro.id}`, { seatLayout: custom, layoutVersion: 1 }, 409);
  await patch(admin, `/vehicles/${micro.id}`, { seatLayout: custom, layoutVersion: 2 });
  assert.equal(await db.seatLayout.count(), 2, "an unchanged layout adds no version");

  const smaller = build(1, 3, 1, 2, 0); // 10 seats: booked seat 11 disappears
  const kept = await patch(admin, `/vehicles/${micro.id}`, { seatLayout: smaller });
  assert.deepEqual(kept.layoutSync.updated, [empty.id]);
  assert.deepEqual(kept.layoutSync.kept.map((k) => [k.tripId, k.seats]), [[sold.id, ["11"]]]);
  view = await trip(sold.id);
  assert.deepEqual([view.seatLayout, view.bookedSeats, view.vehicle.seatCapacity], [custom, [1, 2, 11], 15]);
  const renamed = structuredClone(custom);
  renamed.front[0].label = "A1"; // relabelling a sold seat would contradict its ticket
  assert.equal((await patch(admin, `/vehicles/${micro.id}`, { seatLayout: renamed })).layoutSync.kept.length, 1);
  const blocked = structuredClone(custom);
  blocked.rows[2].seats[2].blocked = true; // seat 11
  assert.equal((await patch(admin, `/vehicles/${micro.id}`, { seatLayout: blocked })).layoutSync.kept.length, 1);
  await api(customer, `/bookings/${oldBooking.id}/cancel`, {});
  assert.deepEqual((await patch(admin, `/vehicles/${micro.id}`, { seatLayout: blocked })).layoutSync.updated, [sold.id]);
  await book(sold.id, [11], 400);
  await patch(admin, `/vehicles/${micro.id}`, { seatCapacity: 13 }, 400);
  console.log("PASS versions, trip snapshots and protection of sold seats");

  // --- Shapes: 0, 1, 2 front seats, both driver sides, different banks, rear rows, crew seats.
  let plate = 0;
  for (const [layout, capacity] of [
    [build(0, 4, 1, 2, 0), 12], [build(1, 3, 1, 2, 4), 14], [build(2, 3, 1, 2, 0), 11], [build(2, 4, 2, 2, 5, "left"), 23], [build(0, 5, 2, 1, 3), 18], [presetLayout(60), 60],
  ]) {
    const v = await api(admin, "/vehicles", { plateNumber: "SHAPE " + ++plate, type: "HIACE", seatLayout: layout }, 201);
    assert.deepEqual([v.seatCapacity, v.seatLayout], [capacity, layout]);
    const t = await newTrip(v.id);
    assert.equal(t.availableSeats, capacity);
    if (layout.front.length) await book(t.id, [1]);
  }
  await api(admin, "/vehicles", { plateNumber: "NO SEATS", type: "HIACE" }, 400);
  const preset = await api(admin, "/vehicles", { plateNumber: "PRESET 15", type: "MICRO", seatCapacity: 15 }, 201);
  assert.deepEqual(preset.seatLayout, presetLayout(15));
  assert.equal((await patch(admin, `/vehicles/${preset.id}`, { seatCapacity: 13 })).seatCapacity, 13);

  const crewed = build(2, 3, 1, 2, 4);
  crewed.rows[0].seats[0] = crew; // seat 3 becomes the conductor
  crewed.rows[3].seats[3] = seat(15, { label: "L4", blocked: true });
  crewed.front[0].label = "A1";
  const van = await api(admin, "/vehicles", { plateNumber: "CREW 1", type: "MICRO", seatLayout: crewed }, 201);
  assert.equal(van.seatCapacity, 13, "driver, conductor and blocked seats are not sold");
  const run = await newTrip(van.id);
  await book(run.id, [3], 400);
  await book(run.id, [15], 400);
  const ticket = await book(run.id, [1, 4]);
  const byCode = await api(null, `/tickets/${ticket.ticketCode}`);
  assert.deepEqual(byCode.seats, [{ seatNumber: 1, seatLabel: "A1" }, { seatNumber: 4, seatLabel: null }]);
  assert.equal(byCode.totalAmount, 200);
  assert.equal((await api(counter, `/bookings/${ticket.id}/payment`, { method: "CASH" })).paymentStatus, "PAID");
  console.log("PASS layout shapes, crew exclusion, ticket labels and payment");

  // --- Seat states.
  await mark(run.id, [5], "RESERVED");
  await mark(run.id, [6, 7], "PACKED");
  view = await mark(run.id, [8], "UNAVAILABLE");
  assert.deepEqual([view.bookedSeats, view.reservedSeats, view.packedSeats, view.unavailableSeats, view.availableSeats], [[1, 4], [5], [6, 7], [8], 7]);
  assert.equal((await api(admin, "/trips")).find((t) => t.id === run.id).availableSeats, 7);
  for (const n of [5, 6, 8]) await book(run.id, [n], 409);
  await mark(run.id, [1], "RESERVED", 409);
  await mark(run.id, [3], "RESERVED", 400);
  await mark(run.id, [5], "AVAILABLE");
  await book(run.id, [5]);
  const noSix = structuredClone(crewed);
  noSix.rows[1].seats[0] = null; // packed seat 6 is held on this trip
  assert.deepEqual((await patch(admin, `/vehicles/${van.id}`, { seatLayout: noSix })).layoutSync.kept[0].seats, ["6"]);
  console.log("PASS available, booked, reserved, packed and unavailable seats");

  // --- Moving a trip to another vehicle keeps sold seats valid.
  const target = await api(admin, "/vehicles", { plateNumber: "SWAP 1", type: "MICRO", seatLayout: build(0, 1, 1, 2, 0) }, 201);
  await patch(admin, `/trips/${run.id}`, { vehicleId: target.id }, 400);
  const fresh = await newTrip(van.id);
  const swapped = await patch(admin, `/trips/${fresh.id}`, { vehicleId: target.id, fare: 150 });
  assert.deepEqual([swapped.vehicle.seatCapacity, swapped.fare], [3, 150]);
  await patch(admin, `/trips/${run.id}`, { vehicleId: van.id, fare: 120 });
  assert.equal((await trip(run.id)).layoutVersion, 1, "editing a trip keeps its snapshot");

  // --- Concurrency.
  const busy = await newTrip(van.id);
  const race = await Promise.all(Array.from({ length: 12 }, (_, i) => raw(customer, "/bookings", { tripId: busy.id, seatNumbers: i % 2 ? [4, 5] : [5, 7], ...passenger })));
  assert.deepEqual(race.map((r) => r.status).sort(), [201, ...Array(11).fill(409)]);
  assert.equal(await db.booking.count({ where: { tripId: busy.id } }), 1);
  for (let i = 0; i < 8; i++) {
    const t = await newTrip(van.id);
    const [b, m] = await Promise.all([
      raw(customer, "/bookings", { tripId: t.id, seatNumbers: [9], ...passenger }),
      raw(admin, `/trips/${t.id}/seats`, { seatNumbers: [9], status: "PACKED" }, "PUT"),
    ]);
    assert.deepEqual([b.status, m.status].sort(), b.status === 201 ? [201, 409] : [200, 409]);
  }
  const without = (n) => { const l = structuredClone(crewed); l.rows[2].seats[n] = null; return l; };
  for (let i = 0; i < 8; i++) {
    await patch(admin, `/vehicles/${van.id}`, { seatLayout: crewed });
    const t = await newTrip(van.id);
    const [b, l] = await Promise.all([
      raw(customer, "/bookings", { tripId: t.id, seatNumbers: [10], ...passenger }),
      raw(admin, `/vehicles/${van.id}`, { seatLayout: without(1) }, "PATCH"),
    ]);
    assert.equal(l.status, 200);
    const now = await trip(t.id);
    const exists = now.seatLayout.rows.some((r) => r.seats.some((s) => s?.number === 10));
    assert.equal(exists, b.status === 201, "a sold seat is always on the trip's layout");
  }
  console.log("PASS concurrent bookings, seat marks and layout edits");

  // --- Driver app and reporting.
  await db.driverAssignment.create({ data: { vehicleId: van.id, driverId: driver.id } });
  const mine = await api(driver, "/trips/assigned");
  const shown = mine.find((t) => t.id === run.id);
  assert.deepEqual([shown.packedSeats, shown.seatLayout], [[6, 7], (await trip(run.id)).seatLayout]);
  assert.ok(mine.every((t) => t.vehicle.id === van.id) && !JSON.stringify(mine).includes("Passenger"));
  assert.deepEqual(await api(otherDriver, "/trips/assigned"), []);
  await api(customer, "/trips/assigned", null, 403);
  const day = (n) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
  const report = await api(admin, `/admin/reports?from=${day(-5)}&to=${day(5)}`);
  // Three trips: the past one ran with 11 seats, the two future ones use the blocked layout (14).
  assert.equal(report.vehicles.find((v) => v.plateNumber === "OLD 11").capacity, 11 + 14 + 14);
  await api(admin, "/admin/stats");
  console.log("PASS driver trips and reports");
}
main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
