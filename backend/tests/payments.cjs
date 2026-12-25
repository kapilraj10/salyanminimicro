// Run against an empty, migrated, disposable local database after npm run build.
// Khalti is replaced by an in-memory fake: this test never contacts the real gateway.
const assert = require("node:assert/strict");
const { once } = require("node:events");
const dbUrl = new URL(process.env.DATABASE_URL);
assert.ok(
  process.env.NODE_ENV === "test" && ["127.0.0.1", "localhost"].includes(dbUrl.hostname) && dbUrl.pathname.endsWith("_payment_test"),
);
const SECRET = "fake-sandbox-key-1234";
Object.assign(process.env, {
  KHALTI_ENABLED: "true",
  KHALTI_ENV: "sandbox",
  KHALTI_SECRET_KEY: SECRET,
  KHALTI_RETURN_URL: "http://localhost:3000/payment/khalti/return",
  KHALTI_WEBSITE_URL: "http://localhost:3000/",
  PAYMENT_ENCRYPTION_KEY: "test-only-encryption-key-0123456789abcdef",
});

// ---------- Fake Khalti ----------
const realFetch = global.fetch;
const sessions = new Map();
const calls = [];
let mode = "ok"; // ok | down | badkey | reject
let count = 0;
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
global.fetch = async (url, init) => {
  const u = new URL(url);
  if (!u.hostname.endsWith("khalti.com")) return realFetch(url, init);
  const body = JSON.parse(init.body);
  const key = init.headers.Authorization;
  calls.push({ host: u.hostname, path: u.pathname, body, key });
  if (mode === "down") throw new TypeError("fetch failed");
  if (mode === "badkey" || !key.startsWith("Key ")) return reply(401, { detail: "Invalid token.", status_code: 401 });
  if (u.pathname.endsWith("/initiate/")) {
    if (mode === "reject") return reply(400, { amount: ["Amount should be greater than Rs. 10"], error_key: "validation_error" });
    const pidx = "pidx" + ++count;
    sessions.set(pidx, { pidx, total_amount: body.amount, status: "Initiated", transaction_id: null, fee: 0, refunded: false });
    return reply(200, { pidx, payment_url: "https://test-pay.khalti.com/?pidx=" + pidx, expires_at: new Date(Date.now() + 1800_000).toISOString(), expires_in: 1800 });
  }
  if (u.pathname.endsWith("/lookup/")) {
    const s = sessions.get(body.pidx);
    if (!s) return reply(404, { detail: "Not found.", error_key: "validation_error" });
    return reply(["Expired", "User canceled"].includes(s.status) ? 400 : 200, s);
  }
  const txn = /merchant-transaction\/(.+)\/refund\/$/.exec(u.pathname)?.[1];
  const s = [...sessions.values()].find((x) => x.transaction_id === txn);
  if (!s) return reply(404, { detail: "Not found." });
  Object.assign(s, { status: "Refunded", refunded: true });
  return reply(200, { detail: "Transaction refund successful." });
};
const settle = (pidx, status, extra) => Object.assign(sessions.get(pidx), { status, ...(status === "Completed" && { transaction_id: "txn-" + pidx }), ...extra });

const { app } = require("../dist/src/app");
const { prisma: db } = require("../dist/src/config/database");
const { signToken } = require("../dist/src/utils/jwt");
const { runPaymentWorker, syncPayment } = require("../dist/src/modules/payments/payments.service");
const { env } = require("../dist/src/config/env");
const server = app.listen(0, "127.0.0.1");
const MIN = 60_000;
const ago = (min) => new Date(Date.now() - min * MIN);

async function main() {
  await once(server, "listening");
  assert.equal(await db.user.count(), 0, "Use a fresh database");
  let phone = 9800100000;
  const user = (role, extra) => db.user.create({ data: { role, name: "Test " + role, phone: String(phone++), passwordHash: "unused", ...extra } });
  const [root, admin, counter, driver] = [await user("ADMIN", { isSuperAdmin: true }), await user("ADMIN"), await user("COUNTER_STAFF"), await user("DRIVER")];
  const seen = [];
  const raw = async (who, path, body, method = body ? "POST" : "GET") => {
    const r = await realFetch(`http://127.0.0.1:${server.address().port}/api${path}`, {
      method,
      headers: { ...(who && { Authorization: "Bearer " + signToken({ sub: who.id, role: who.role }) }), "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
    const text = await r.text();
    seen.push(text);
    return { status: r.status, body: JSON.parse(text) };
  };
  const api = async (who, path, body, expected = 200, method) => {
    const r = await raw(who, path, body, method);
    assert.equal(r.status, expected, `${path} ${JSON.stringify(r.body).slice(0, 300)}`);
    return expected < 400 ? r.body.data : r.body;
  };
  const route = await db.route.create({ data: { origin: "a", destination: "b", durationMinutes: 60, baseFare: 900 } });
  const vehicle = await db.vehicle.create({ data: { plateNumber: "PAY 1", seatCapacity: 11 } });
  const newTrip = (fare = 900) => api(root, "/trips", { routeId: route.id, vehicleId: vehicle.id, departureAt: new Date(Date.now() + 48 * 3600_000), fare }, 201);
  const passenger = { passengerName: "Test Passenger", passengerPhone: "9812345678" };
  // A fresh customer per checkout keeps the limits on attempts out of unrelated checks.
  const start = async (tripId, seatNumbers, expected = 201, who, extra) => {
    who ??= await user("CUSTOMER");
    const view = await api(who, "/payments/khalti/initiate", { tripId, seatNumbers, ...passenger, ...extra }, expected);
    if (expected !== 201) return { who, view };
    const payment = await db.gatewayPayment.findUniqueOrThrow({ where: { bookingId: view.bookingId } });
    return { who, view, payment, id: view.bookingId };
  };
  const booking = (id) => db.booking.findUniqueOrThrow({ where: { id }, include: { seats: true, payment: true } });
  const seats = (tripId) => api(null, "/trips/" + tripId);

  // --- Initiation: server-side price, held seats, safe response.
  const trip = await newTrip();
  const a = await start(trip.id, [1, 2], 201, undefined, { amount: 1, totalAmount: 1, fare: 1 });
  const sent = calls.find((c) => c.path === "/api/v2/epayment/initiate/");
  assert.equal(sent.host, "dev.khalti.com");
  assert.equal(sent.key, "Key " + SECRET);
  assert.equal(sent.body.amount, 180000, "900 x 2 rupees in paisa, whatever the client sent");
  assert.equal(sent.body.purchase_order_name, "Salyan Mini Micro Ticket");
  assert.deepEqual(sent.body.customer_info, { name: "Test Passenger", phone: "9812345678" });
  assert.match(a.view.paymentUrl, /^https:\/\/test-pay\.khalti\.com\//);
  assert.equal(a.view.state, "WAITING");
  let view = await seats(trip.id);
  assert.deepEqual([view.bookedSeats, view.reservedSeats, view.availableSeats], [[], [1, 2], 9]);
  await api(counter, "/bookings", { tripId: trip.id, seatNumbers: [2], ...passenger }, 409);
  await start(trip.id, [1], 409);
  await start(trip.id, [99], 400);
  await api(null, "/payments/khalti/initiate", { tripId: trip.id, seatNumbers: [5], ...passenger }, 401);
  await api(null, "/tickets/" + (await booking(a.id)).ticketCode, undefined, 404);
  console.log("PASS initiation uses the database price and holds the seats");

  // --- Repeating a request reopens the same session.
  const again = await start(trip.id, [2, 1], 201, a.who);
  assert.deepEqual([again.id, again.view.paymentUrl], [a.id, a.view.paymentUrl]);
  assert.equal(calls.filter((c) => c.path.endsWith("/initiate/")).length, 1);
  const twin = await user("CUSTOMER");
  const twins = await Promise.all([1, 2, 3].map(() => raw(twin, "/payments/khalti/initiate", { tripId: trip.id, seatNumbers: [3], ...passenger })));
  assert.equal(await db.booking.count({ where: { userId: twin.id } }), 1);
  assert.ok(twins.every((r) => [201, 409].includes(r.status)));
  console.log("PASS duplicate initiation creates one booking and one payment");

  // --- Two passengers racing for one seat.
  const race = await Promise.all((await Promise.all([1, 2, 3, 4, 5].map(() => user("CUSTOMER")))).map((u, i) =>
    raw(u, i % 2 ? "/bookings" : "/payments/khalti/initiate", { tripId: trip.id, seatNumbers: [4], ...passenger })));
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409, 409, 409, 409]);
  console.log("PASS racing cash and Khalti bookings sell a seat once");

  // --- Callback parameters prove nothing.
  const callback = (pidx, extra) => api(null, "/payments/khalti/return", { pidx, ...extra });
  const old = () => db.gatewayPayment.updateMany({ data: { lastCheckedAt: null } });
  let result = await callback(a.payment.pidx, { status: "Completed", transaction_id: "forged", amount: 180000 });
  assert.equal(result.state, "WAITING");
  assert.equal((await booking(a.id)).paymentStatus, "UNPAID");
  assert.equal(result.paymentUrl, null);
  assert.ok(!JSON.stringify(result).includes("9812345678") && !JSON.stringify(result).includes("Test Passenger"));
  await api(null, "/payments/khalti/return", { pidx: "unknown-pidx" }, 404);
  await api(counter, `/bookings/${a.id}/payment`, { status: "PAID", method: "CASH" }, 400);
  await api(root, `/bookings/${a.id}/payment`, { status: "PAID", method: "KHALTI" }, 400);
  await api(await user("CUSTOMER"), `/payments/bookings/${a.id}/check`, {}, 403);
  console.log("PASS forged callbacks and staff cannot mark a Khalti payment as paid");

  // --- Success, many times at once.
  settle(a.payment.pidx, "Completed");
  await old();
  await Promise.all([1, 2, 3, 4, 5].map(() => callback(a.payment.pidx)).concat([1, 2, 3].map(() => syncPayment(a.payment.id))));
  let b = await booking(a.id);
  assert.deepEqual([b.status, b.paymentStatus, b.paymentMethod, b.paymentRef, b.seats.length], ["CONFIRMED", "PAID", "KHALTI", "txn-" + a.payment.pidx, 2]);
  assert.equal(await db.paymentEvent.count({ where: { bookingId: a.id, action: "PAID" } }), 1);
  assert.equal((await callback(a.payment.pidx)).state, "PAID");
  assert.deepEqual((await seats(trip.id)).bookedSeats.slice(0, 2), [1, 2]);
  const ticket = await api(null, "/tickets/" + b.ticketCode);
  assert.equal(ticket.paymentRef, "txn-" + a.payment.pidx);
  await api(counter, `/bookings/${a.id}/payment`, { status: "UNPAID" }, 400);
  console.log("PASS parallel callbacks confirm one ticket exactly once");

  // --- Amount and unknown statuses.
  const t2 = await newTrip();
  const wrong = await start(t2.id, [1]);
  settle(wrong.payment.pidx, "Completed", { total_amount: 1000 });
  await syncPayment(wrong.payment.id);
  b = await booking(wrong.id);
  assert.deepEqual([b.status, b.paymentStatus, b.payment.reviewReason], ["PENDING", "UNPAID", "AMOUNT_MISMATCH"]);
  const odd = await start(t2.id, [2]);
  settle(odd.payment.pidx, "Brand New Status");
  await syncPayment(odd.payment.id);
  b = await booking(odd.id);
  assert.deepEqual([b.status, b.paymentStatus, b.payment.status, b.payment.needsReview], ["PENDING", "UNPAID", "UNKNOWN", true]);
  console.log("PASS wrong amounts and unknown statuses are never paid");

  // --- Cancelled, expired, failed; then a late success.
  const ended = {};
  for (const [i, status] of ["User canceled", "Expired", "Failed"].entries()) {
    const c = await start(t2.id, [3 + i]);
    settle(c.payment.pidx, status);
    assert.equal((await api(c.who, `/payments/bookings/${c.id}/check`, {})).state, ["CANCELED", "EXPIRED", "FAILED"][i]);
    b = await booking(c.id);
    assert.deepEqual([b.status, b.seats.length], ["CANCELLED", 0]);
    ended[status] = c;
  }
  const late = ended["Expired"];
  settle(late.payment.pidx, "Completed");
  await syncPayment(late.payment.id);
  b = await booking(late.id);
  assert.deepEqual([b.status, b.paymentStatus, b.seats.map((s) => s.seatNumber)], ["CONFIRMED", "PAID", [4]]);
  await api(counter, "/bookings", { tripId: t2.id, seatNumbers: [3], ...passenger }, 201);
  const lost = ended["User canceled"];
  settle(lost.payment.pidx, "Completed");
  await syncPayment(lost.payment.id);
  b = await booking(lost.id);
  assert.deepEqual([b.status, b.paymentStatus, b.payment.reviewReason, b.seats.length], ["CANCELLED", "PAID", "SEATS_UNAVAILABLE", 0]);
  assert.equal(await db.bookingSeat.count({ where: { tripId: t2.id, seatNumber: 3 } }), 1);
  console.log("PASS ended payments free seats; late successes are restored or flagged, never double-booked");

  // --- Gateway trouble.
  mode = "down";
  await start(t2.id, [6], 502);
  mode = "badkey";
  await start(t2.id, [6], 502);
  mode = "reject";
  await start(t2.id, [6], 502);
  mode = "ok";
  assert.equal(await db.bookingSeat.count({ where: { tripId: t2.id, seatNumber: 6 } }), 0);
  const net = await start(t2.id, [6]);
  mode = "down";
  const offline = await callback(net.payment.pidx);
  assert.deepEqual([offline.state, offline.verified], ["WAITING", false]);
  await api(net.who, `/bookings/${net.id}/cancel`, {}, 503);
  assert.equal((await booking(net.id)).seats.length, 1, "Seats stay held while the outcome is unknown");
  mode = "ok";
  settle(net.payment.pidx, "Completed");
  await db.gatewayPayment.update({ where: { id: net.payment.id }, data: { nextCheckAt: ago(1) } });
  await runPaymentWorker();
  assert.equal((await booking(net.id)).paymentStatus, "PAID");
  console.log("PASS network failures keep the hold and the worker finishes the payment");

  // --- Restart between saving the hold and hearing from Khalti; abandoned checkout.
  const t3 = await newTrip();
  const crash = await start(t3.id, [1]);
  await db.gatewayPayment.update({ where: { id: crash.payment.id }, data: { status: "CREATED", pidx: null, paymentUrl: null, nextCheckAt: ago(1) } });
  const left = await start(t3.id, [2]);
  await db.gatewayPayment.update({ where: { id: left.payment.id }, data: { expiresAt: ago(20), nextCheckAt: ago(1) } });
  const slow = await start(t3.id, [3]);
  settle(slow.payment.pidx, "Pending");
  await db.gatewayPayment.update({ where: { id: slow.payment.id }, data: { expiresAt: ago(90), nextCheckAt: ago(1) } });
  await runPaymentWorker();
  assert.deepEqual([(await booking(crash.id)).status, (await booking(left.id)).status], ["CANCELLED", "CANCELLED"]);
  b = await booking(slow.id);
  assert.deepEqual([b.status, b.seats.length, b.payment.reviewReason], ["PENDING", 1, "STUCK_PENDING"]);
  await api(slow.who, `/bookings/${slow.id}/cancel`, {}, 409);
  console.log("PASS restart, abandoned and stuck payments");

  // --- Passenger cancels an open checkout; paying afterwards needs staff.
  const quit = await start(t3.id, [4]);
  await api(quit.who, `/bookings/${quit.id}/cancel`, {});
  settle(quit.payment.pidx, "Completed");
  await syncPayment(quit.payment.id);
  b = await booking(quit.id);
  assert.deepEqual([b.status, b.paymentStatus, b.payment.reviewReason], ["CANCELLED", "PAID", "PAID_AFTER_CANCEL"]);
  console.log("PASS payment after cancelling is flagged");

  // --- Cash: unpaid, expiry, collection.
  const t4 = await newTrip();
  const cust = await user("CUSTOMER");
  const settings = { khaltiEnabled: true, cashEnabled: true, environment: "sandbox", websiteUrl: "http://localhost:3000/", returnUrl: "http://localhost:3000/payment/khalti/return", cashHoldMinutes: 60 };
  await api(root, "/payments/settings", settings, 200, "PUT");
  const cash = [1, 2].map((n) => api(cust, "/bookings", { tripId: t4.id, seatNumbers: [n], ...passenger }, 201));
  const [c1, c2] = await Promise.all(cash);
  const desk = await api(counter, "/bookings", { tripId: t4.id, seatNumbers: [3], ...passenger }, 201);
  assert.deepEqual([c1.paymentMethod, c1.paymentStatus, !!c1.holdExpiresAt, desk.holdExpiresAt], ["CASH", "UNPAID", true, null]);
  for (const who of [cust, driver]) await api(who, `/bookings/${c1.id}/payment`, { status: "PAID", method: "CASH" }, 403);
  const paid = await Promise.all([1, 2].map(() => raw(counter, `/bookings/${c1.id}/payment`, { status: "PAID", method: "CASH", reference: "R1" })));
  assert.deepEqual(paid.map((r) => r.status).sort(), [200, 409]);
  await db.booking.updateMany({ where: { tripId: t4.id }, data: { holdExpiresAt: ago(1) } });
  await db.booking.update({ where: { id: desk.id }, data: { holdExpiresAt: null } });
  await runPaymentWorker();
  assert.deepEqual([(await booking(c1.id)).status, (await booking(c2.id)).status, (await booking(desk.id)).status], ["CONFIRMED", "CANCELLED", "CONFIRMED"]);
  console.log("PASS cash stays unpaid until staff collect it and expires when configured");

  // --- Settings: super admin only, key masked and encrypted, environments separate.
  for (const who of [admin, counter, cust]) await api(who, "/payments/settings", undefined, 403);
  await api(admin, "/payments/settings", settings, 403, "PUT");
  await api(admin, "/users/" + admin.id, { isSuperAdmin: true }, 403, "PATCH");
  await api(admin, "/users/" + root.id, { password: "stolen-password" }, 403, "PATCH");
  await api(root, "/payments/settings", { ...settings, khaltiEnabled: false, cashEnabled: false }, 400, "PUT");
  await api(root, "/payments/settings", { ...settings, environment: "production" }, 400, "PUT");
  const https = { ...settings, websiteUrl: "https://example.com/", returnUrl: "https://example.com/payment/khalti/return" };
  await api(root, "/payments/settings", { ...https, environment: "production" }, 400, "PUT"); // the sandbox key is not used for production
  const LIVE = "fake-production-key-9876";
  const saved = await api(root, "/payments/settings", { ...https, environment: "production", secretKey: LIVE }, 200, "PUT");
  assert.deepEqual([saved.secrets.production.masked, saved.secrets.sandbox.masked], ["••••••••9876", "••••••••1234"]);
  assert.ok(!JSON.stringify(await db.setting.findMany()).includes(LIVE));
  const open = await start(t4.id, [5]);
  assert.deepEqual([calls.at(-1).host, calls.at(-1).key], ["khalti.com", "Key " + LIVE]);
  await syncPayment(slow.payment.id);
  assert.deepEqual([calls.at(-1).host, calls.at(-1).key], ["dev.khalti.com", "Key " + SECRET]);
  const live = await api(admin, "/payments?pageSize=100");
  assert.equal(live.environment, "production");
  assert.ok(!live.items.some((i) => i.bookingId === a.id) && live.items.some((i) => i.bookingId === open.id));
  await api(root, "/payments/settings/test", {});
  mode = "badkey";
  await api(root, "/payments/settings/test", {}, 502);
  mode = "ok";
  await api(root, "/payments/settings", settings, 200, "PUT");
  assert.ok(!JSON.stringify(await api(null, "/settings")).includes("khalti"));
  console.log("PASS gateway settings are restricted, masked, encrypted and separate per environment");

  // --- Admin list, verify, refund, audit trail.
  await api(counter, "/payments", undefined, 403);
  await api(cust, "/payments", undefined, 403);
  const list = await api(admin, "/payments?pageSize=100");
  const amounts = list.summary;
  assert.equal(amounts.total.amount, amounts.cash.amount + amounts.khalti.amount);
  assert.equal(amounts.cash.amount, 900);
  for (const q of ["method=KHALTI", "method=CASH", "status=REVIEW", "status=PENDING", "status=FAILED", `vehicleId=${vehicle.id}`, `routeId=${route.id}`, "from=2020-01-01&to=2020-01-02"]) {
    const page = await api(admin, "/payments?pageSize=100&" + q);
    assert.equal(page.items.length > 0, !q.startsWith("from"), q);
  }
  await api(admin, `/payments/${slow.payment.id}/refund`, { reason: "not paid" }, 400);
  const refunds = await Promise.all([1, 2, 3].map(() => raw(admin, `/payments/${a.payment.id}/refund`, { reason: "Passenger request" })));
  assert.equal(refunds.filter((r) => r.status === 200).length, 1);
  assert.equal(calls.filter((c) => c.path.endsWith("/refund/")).length, 1);
  b = await booking(a.id);
  assert.deepEqual([b.status, b.paymentStatus, b.payment.status, b.seats.length], ["CANCELLED", "REFUNDED", "REFUNDED", 0]);
  settle(late.payment.pidx, "Refunded"); // refunded from Khalti's own dashboard
  await api(admin, `/payments/${late.payment.id}/verify`, {});
  assert.equal((await booking(late.id)).paymentStatus, "REFUNDED");
  await api(admin, `/payments/${lost.payment.id}/resolve`, { note: "Moved to another trip" });
  await api(admin, "/payments/reconcile", {});
  const history = await api(admin, `/payments/bookings/${a.id}/history`);
  assert.deepEqual(history.map((e) => e.action), ["CHECKOUT_CREATED", "CHECKOUT_OPENED", "PAID", "REFUND_REQUESTED", "REFUNDED"]);
  await assert.rejects(db.paymentEvent.updateMany({ data: { action: "X" } }));
  await assert.rejects(db.paymentEvent.deleteMany({}));
  await db.user.update({ where: { id: admin.id }, data: { isActive: false } });
  await api(admin, "/payments", undefined, 403);
  console.log("PASS filters, single refund, reconciliation and append-only history");

  // --- Rate limit, and no secret in any response.
  const pest = await user("CUSTOMER");
  const codes = [];
  for (let i = 0; i < 8; i++) codes.push((await raw(pest, "/payments/khalti/initiate", { tripId: t4.id, seatNumbers: [99], ...passenger })).status);
  assert.deepEqual(codes.slice(-2), [429, 429]);
  assert.ok(!seen.some((text) => text.includes(SECRET) || text.includes(LIVE)));
  assert.equal(env.NODE_ENV, "test");
  console.log("PASS rate limiting, and the secret key never appears in a response");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    server.close();
    await db.$disconnect();
    process.exit();
  });
