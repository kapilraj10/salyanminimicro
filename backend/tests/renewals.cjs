// Run against an empty, migrated, disposable local database after npm run build.
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { execFileSync } = require("node:child_process");
const dbUrl = new URL(process.env.DATABASE_URL);
assert.ok(
  process.env.NODE_ENV === "test" &&
    ["127.0.0.1", "localhost"].includes(dbUrl.hostname) &&
    dbUrl.pathname.endsWith("_renewal_test"),
);
const { app } = require("../dist/src/app");
const { prisma: db } = require("../dist/src/config/database");
const { signToken } = require("../dist/src/utils/jwt");
const { localDay, milestone, schedule, deliver } = require("../dist/src/modules/renewals/scheduler");
const server = app.listen(0, "127.0.0.1");
const realFetch = global.fetch;
const day = (n) => new Date(Date.parse(localDay()) + 86400000 * n).toISOString().slice(0, 10);
async function main() {
  await once(server, "listening");
  assert.equal(await db.user.count(), 0, "Use a fresh database");
  const [admin, a, b, customer] = await Promise.all(
    ["ADMIN", "DRIVER", "DRIVER", "CUSTOMER"].map((role, i) =>
      db.user.create({ data: { role, name: "Test " + i, phone: "980012300" + i, passwordHash: "unused" } }),
    ),
  );
  const api = async (user, path, body, expected = 200, method = body ? "POST" : "GET") => {
    const r = await realFetch("http://127.0.0.1:" + server.address().port + "/api" + path, {
      method,
      headers: {
        Authorization: "Bearer " + signToken({ sub: user.id, role: user.role }),
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const result = r.headers.get("content-type")?.includes("json") ? await r.json() : { data: await r.text() };
    assert.equal(r.status, expected, path + JSON.stringify(result).slice(0, 200));
    return result.data;
  };
  const call = (user, p, ...args) => api(user, "/renewals" + p, ...args);
  const car = await db.vehicle.create({ data: { plateNumber: "TEST 1", seatCapacity: 15 } });
  const car2 = await db.vehicle.create({ data: { plateNumber: "TEST 2", seatCapacity: 25 } });
  const assign = (id, driver) => call(admin, "/vehicles/" + id + "/driver", { driverId: driver.id }, 200, "PUT");
  await assign(car.id, a);
  await assign(car2.id, b);
  await call(customer, "", null, 403);
  await call(a, "/policy", {}, 403, "PUT");
  await call(a, "/documents", {}, 403);
  assert.equal((await call(a, "")).vehicles.length, 1);
  const record = {
    vehicleId: car.id,
    kind: "BILL_BOOK",
    number: "TEST-B",
    issued: day(-360),
    expiry: day(7),
    nextRenewal: day(7),
    action: "CREATE",
    version: 0,
  };
  const form = new FormData();
  for (const [k, v] of Object.entries(record)) form.append(k, String(v));
  form.append("file", new Blob(["%PDF-test"], { type: "application/pdf" }), "test.pdf");
  const upload = await realFetch("http://127.0.0.1:" + server.address().port + "/api/renewals/documents", {
    method: "POST",
    body: form,
    headers: { Authorization: "Bearer " + signToken({ sub: admin.id, role: admin.role }) },
  });
  const bill = (await upload.json()).data;
  assert.ok(bill.fileId);
  assert.equal(await call(a, "/files/" + bill.fileId), "%PDF-test");
  await call(b, "/files/" + bill.fileId, null, 404);
  await call(b, "/documents/" + bill.id + "/history", null, 404);
  const road = await call(admin, "/documents", {
    ...record,
    kind: "ROAD_PERMIT",
    number: "TEST-R",
    expiry: day(-1),
    nextRenewal: day(-1),
  });
  const other = await call(admin, "/documents", { ...record, vehicleId: car2.id, expiry: day(90) });
  await call(admin, "/documents", record, 409);
  const fleet = await call(admin, "");
  assert.equal(fleet.vehicles.flatMap((v) => v.documents).find((d) => d.id === road.id).status, "EXPIRED");
  const offsets = [30, 15, 7, 3, 1, 0];
  assert.deepEqual(fleet.policy.offsets, offsets);
  for (const n of offsets) assert.equal(milestone(n, fleet.policy), n);
  assert.equal(localDay(new Date("2026-12-23T18:14:59Z")), "2026-12-23");
  assert.equal(localDay(new Date("2026-12-23T18:15:00Z")), "2026-12-24");
  await call(admin, "/policy", { ...fleet.policy, repeatDays: 3 }, 200, "PUT");
  assert.equal(milestone(-3, { offsets, repeatDays: 3 }), -1);
  assert.equal(milestone(-4, { offsets, repeatDays: 3 }), -4);
  await call(a, "/devices", { token: "ExpoPushToken[local_test]", active: true });
  await Promise.all([schedule(), schedule()]);
  const inbox = (user) => call(user, "/notifications");
  assert.equal((await inbox(a)).length, 2);
  // A fresh worker process catches up two days late and does not repeat a milestone.
  const worker = require.resolve("../dist/src/modules/renewals/scheduler");
  const restart = () =>
    execFileSync(process.execPath, [
      "-e",
      `require(${JSON.stringify(worker)}).schedule(new Date('${day(3)}T06:00:00Z')).then(()=>process.exit(0))`,
    ]);
  restart();
  restart();
  assert.equal((await inbox(a)).length, 3);
  console.log("PASS permissions, file isolation, dates, both document types, parallel and restarted schedulers");
  let sends = 0,
    receipts = 0;
  global.fetch = async (url, options) => {
    assert.match(url, /^https:\/\/exp.host\//);
    if (url.endsWith("getReceipts")) {
      receipts++;
      const id = JSON.parse(options.body).ids[0];
      return Response.json({ data: { [id]: { status: "ok" } } });
    }
    sends++;
    if (sends === 1) return new Response(null, { status: 503 });
    return Response.json({ data: [{ status: "ok", id: "fake-" + sends }] });
  };
  await Promise.all([deliver(), deliver()]);
  assert.equal(sends, 2);
  assert.equal(await db.pushDelivery.count({ where: { state: "CANCELLED" } }), 1);
  assert.equal(await db.pushDelivery.count({ where: { state: "RETRY" } }), 1);
  const advance = () => db.pushDelivery.updateMany({ data: { nextAttempt: new Date(0) } });
  await advance();
  await deliver();
  await advance();
  await deliver();
  assert.equal(sends, 3);
  assert.equal(receipts, 2);
  console.log("PASS simulated provider retry, claim and receipts (no device or network push)");
  const manual = {
    documentIds: [bill.id, other.id],
    requestId: "manual-123",
    title: "Reminder {plate}",
    message: "{kind} {expiry}",
  };
  await Promise.all([call(admin, "/reminders", manual), call(admin, "/reminders", manual)]);
  assert.equal((await inbox(b)).length, 1);
  const notice = (await inbox(a))[0];
  assert.equal(notice.title, "Reminder TEST 1");
  await call(b, "/notifications/" + notice.id + "/read", {}, 404);
  await call(a, "/notifications/" + notice.id + "/read", {});
  assert.ok((await inbox(a))[0].readAt);
  await call(admin, "/documents", {
    ...record,
    version: 1,
    action: "RENEW",
    expiry: day(365),
    nextRenewal: day(360),
    lastRenewed: day(0),
  });
  await schedule();
  await deliver();
  assert.equal(sends, 3);
  assert.ok((await inbox(a)).every((n) => n.documentId !== bill.id));
  assert.equal((await call(a, "/documents/" + bill.id + "/history")).length, 2);
  await assign(car.id, b);
  assert.equal((await inbox(a)).length, 0);
  await call(a, "/files/" + bill.fileId, null, 404);
  await schedule();
  assert.equal((await inbox(b)).length, 2);
  assert.ok((await call(admin, "/audit")).length >= 9);
  await db.user.update({ where: { id: b.id }, data: { isActive: false } });
  await call(b, "", null, 403);
  console.log("PASS manual bulk idempotency, read status, renewal, reassignment, revoked account and audit");
  const route = await db.route.create({ data: { origin: "a", destination: "b", durationMinutes: 60, baseFare: 900 } });
  const trip = await db.trip.create({
    data: { vehicleId: car.id, routeId: route.id, fare: 900, departureAt: new Date(Date.now() + 86400000) },
  });
  const book = {
    tripId: trip.id,
    seatNumbers: [1, 2],
    passengerName: "Test Passenger",
    passengerPhone: customer.phone,
  };
  for (const n of [0, 16]) await api(customer, "/bookings", { ...book, seatNumbers: [n] }, 400);
  const responses = await Promise.all(
    Array.from({ length: 8 }, () =>
      realFetch("http://127.0.0.1:" + server.address().port + "/api/bookings", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + signToken({ sub: customer.id, role: customer.role }),
          "Content-Type": "application/json",
        },
        body: JSON.stringify(book),
      }),
    ),
  );
  assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409, 409, 409, 409, 409, 409, 409]);
  const ticket = (await responses.find((r) => r.status === 201).json()).data;
  assert.equal(ticket.totalAmount, 1800);
  assert.equal((await api(customer, "/bookings/" + ticket.id)).ticketCode, ticket.ticketCode);
  await api(customer, "/bookings/" + ticket.id + "/cancel", {});
  assert.equal(await db.bookingSeat.count(), 0);
  console.log("PASS seat IDs, concurrent protection, fare, ticket retrieval and cancellation");
}
main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    global.fetch = realFetch;
    server.close();
    await db.$disconnect();
  });
