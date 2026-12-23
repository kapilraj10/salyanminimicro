import { prisma } from "../../config/database";
import type { Prisma, RenewalPolicy, VehicleDocument } from "../../generated/prisma/client";
import { ApiError } from "../../utils/response";

export type Tx = Prisma.TransactionClient;
const day = 86400000;
const kathmandu = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kathmandu",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const localDay = (now = new Date()) => kathmandu.format(now);
export const remaining = (expiry: Date, now = new Date()) => (expiry.getTime() - Date.parse(localDay(now))) / day;

// After downtime send just the latest due milestone, never a burst of missed alerts.
export function milestone(days: number, policy: Pick<RenewalPolicy, "offsets" | "repeatDays">) {
  if (days < 0) return -1 - Math.floor((-days - 1) / policy.repeatDays) * policy.repeatDays;
  return policy.offsets.filter((n) => n >= days).sort((a, b) => a - b)[0];
}

export const policyFor = (db: Tx) => db.renewalPolicy.upsert({ where: { id: 1 }, create: { id: 1 }, update: {} });
export async function lockVehicle(db: Tx, id: string) {
  const found = await db.$queryRaw<{ id: string }[]>`SELECT id FROM "Vehicle" WHERE id=${id} FOR UPDATE`;
  if (!found.length) throw new ApiError(404, "Vehicle not found");
}

export async function cancelPending(db: Tx, filter: Prisma.RenewalNoticeWhereInput) {
  await db.pushDelivery.updateMany({
    where: { notice: filter, state: { in: ["QUEUED", "RETRY", "SENDING"] } },
    data: { state: "CANCELLED" },
  });
  await db.renewalNotice.updateMany({ where: { ...filter, cancelledAt: null }, data: { cancelledAt: new Date() } });
}

type Target = VehicleDocument & {
  vehicle: {
    plateNumber: string;
    assignment: { driverId: string; driver: { isActive: boolean; role: string } } | null;
  };
};
export const targetInclude = {
  vehicle: {
    select: { plateNumber: true, assignment: { include: { driver: { select: { isActive: true, role: true } } } } },
  },
} as const;

export async function enqueue(
  db: Tx,
  doc: Target,
  template: { title: string; message: string },
  source: "AUTO" | "MANUAL",
  key: string,
  now = new Date(),
) {
  const owner = doc.vehicle.assignment;
  if (!owner?.driver.isActive || owner.driver.role !== "DRIVER")
    throw new ApiError(400, "Assign an active driver first");
  const driverId = owner.driverId;
  const days = remaining(doc.expiry, now);
  const unit = Math.abs(days) === 1 ? "day" : "days";
  const vars: Record<string, string> = {
    plate: doc.vehicle.plateNumber,
    kind: doc.kind === "BILL_BOOK" ? "Bill book" : "Road permit",
    expiry: doc.expiry.toISOString().slice(0, 10),
    status: days === 0 ? "Due today" : days > 0 ? `${days} ${unit} left` : `${-days} ${unit} overdue`,
  };
  const render = (s: string) => s.replace(/\{(plate|kind|expiry|status)\}/g, (_, k) => vars[k]);
  const dedupe = JSON.stringify([source, doc.id, driverId, doc.cycle, key]);
  const existing = await db.renewalNotice.findUnique({ where: { dedupe }, select: { id: true } });
  if (existing) return existing;
  // Keep the in-app timeline, but don't deliver yesterday's queued push
  // alongside a newer milestone when the worker comes back online.
  if (source === "AUTO") {
    await db.pushDelivery.updateMany({
      where: {
        notice: { documentId: doc.id, source: "AUTO" },
        ticket: null,
        state: { in: ["QUEUED", "RETRY", "SENDING"] },
      },
      data: { state: "CANCELLED", detail: "Newer renewal milestone" },
    });
  }
  const devices = await db.pushDevice.findMany({ where: { driverId, active: true }, select: { id: true } });
  return db.renewalNotice.create({
    data: {
      documentId: doc.id,
      driverId,
      cycle: doc.cycle,
      source,
      dedupe,
      title: render(template.title),
      message: render(template.message),
      deliveries: { create: devices.map((d) => ({ deviceId: d.id })) },
    },
    select: { id: true },
  });
}

export async function schedule(now = new Date()) {
  const policy = await policyFor(prisma);
  const end = new Date(Date.parse(localDay(now)) + Math.max(0, ...policy.offsets) * day);
  const docs = await prisma.vehicleDocument.findMany({
    where: {
      expiry: { lte: end },
      vehicle: { isActive: true, assignment: { driver: { role: "DRIVER", isActive: true } } },
    },
    select: {
      id: true,
      vehicleId: true,
      expiry: true,
      cycle: true,
      vehicle: { select: { assignment: { select: { driverId: true } } } },
    },
  });
  const pending = docs.flatMap((item) => {
    const due = milestone(remaining(item.expiry, now), policy);
    if (due === undefined) return [];
    const dedupe = JSON.stringify(["AUTO", item.id, item.vehicle.assignment?.driverId, item.cycle, String(due)]);
    return [{ item, due, dedupe }];
  });
  if (!pending.length) return;
  const existing = new Set(
    (
      await prisma.renewalNotice.findMany({
        where: { dedupe: { in: pending.map((row) => row.dedupe) } },
        select: { dedupe: true },
      })
    ).map((row) => row.dedupe),
  );
  for (const { item, due, dedupe } of pending) {
    if (existing.has(dedupe)) continue;
    await prisma.$transaction(async (db) => {
      await lockVehicle(db, item.vehicleId);
      const doc = await db.vehicleDocument.findFirst({
        where: { id: item.id, cycle: item.cycle, vehicle: { isActive: true } },
        include: targetInclude,
      });
      if (doc?.vehicle.assignment?.driver.isActive && doc.vehicle.assignment.driver.role === "DRIVER")
        await enqueue(db, doc, policy, "AUTO", String(due), now);
    });
  }
}

type Result = { status: "ok" | "error"; id?: string; details?: { error?: string } };
async function expo(endpoint: string, body: unknown) {
  const token = process.env.EXPO_ACCESS_TOKEN;
  const response = await fetch("https://exp.host/--/api/v2/push/" + endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw Error("Expo HTTP " + response.status);
  return ((await response.json()) as { data: Record<string, Result> }).data;
}

export async function deliver() {
  const due: Prisma.PushDeliveryWhereInput = {
    state: { in: ["QUEUED", "SENDING", "RETRY", "SUBMITTED"] },
    nextAttempt: { lte: new Date() },
  };
  const jobs = await prisma.pushDelivery.findMany({
    where: due,
    orderBy: { nextAttempt: "asc" },
    take: 100,
    select: { id: true },
  });
  for (const { id } of jobs) {
    // Atomic lease across processes. Abandoned leases are reclaimed after restart.
    const lease = new Date(Date.now() + 60000);
    const claim = await prisma.pushDelivery.updateMany({
      where: { id, ...due },
      data: { nextAttempt: lease, attempts: { increment: 1 }, state: "SENDING" },
    });
    if (!claim.count) continue;
    const job = await prisma.pushDelivery.findUniqueOrThrow({
      where: { id },
      include: { device: true, notice: { include: { document: { include: targetInclude } } } },
    });
    const { ticket, device, notice, attempts } = job;
    const doc = notice.document,
      owner = doc.vehicle.assignment;
    const finish = (
      state: string,
      detail: string | null = null,
      delay = 0,
      extra: Prisma.PushDeliveryUpdateManyMutationInput = {},
    ) =>
      prisma.pushDelivery.updateMany({
        where: { id, state: "SENDING", nextAttempt: lease },
        data: { state, detail, nextAttempt: new Date(Date.now() + delay), ...extra },
      });
    if (
      notice.cancelledAt ||
      !device.active ||
      device.driverId !== notice.driverId ||
      owner?.driverId !== notice.driverId ||
      !owner.driver.isActive ||
      owner.driver.role !== "DRIVER" ||
      doc.cycle !== notice.cycle
    ) {
      await finish("CANCELLED");
      continue;
    }
    try {
      const data = ticket
        ? await expo("getReceipts", { ids: [ticket] })
        : await expo("send", [
            {
              to: device.token,
              title: notice.title,
              body: notice.message,
              sound: "default",
              channelId: "renewals",
              ttl: 3600,
              data: { documentId: doc.id, noticeId: notice.id },
            },
          ]);
      const result = data?.[ticket || "0"];
      if (!result) throw Error("Awaiting Expo response");
      if (result.status === "ok") {
        if (ticket) await finish("PROVIDER_ACCEPTED");
        else if (result.id) await finish("SUBMITTED", null, 900000, { ticket: result.id, attempts: 0 });
        else throw Error("Missing Expo ticket");
      } else {
        const reason = result.details?.error || "Provider rejected message";
        if (reason === "DeviceNotRegistered")
          await prisma.pushDevice.updateMany({
            where: { id: device.id, driverId: notice.driverId },
            data: { active: false },
          });
        if (reason === "MessageRateExceeded" && attempts < 5 && !ticket)
          await finish("RETRY", reason, 60000 * 2 ** attempts);
        else await finish("FAILED", reason);
      }
    } catch (err) {
      const exhausted = attempts >= (ticket ? 24 : 5);
      await finish(
        exhausted ? (ticket ? "UNKNOWN" : "FAILED") : ticket ? "SUBMITTED" : "RETRY",
        err instanceof Error ? err.message : "Push request failed",
        ticket ? 900000 : 60000 * 2 ** attempts,
      );
    }
  }
}

export function startRenewals() {
  let busy = false;
  async function run() {
    if (busy) return;
    busy = true;
    try {
      await schedule().catch((err) => console.error("Renewal scheduling failed", err));
      await deliver();
    } catch (err) {
      console.error("Renewal worker failed", err);
    } finally {
      busy = false;
    }
  }
  const timer = setInterval(run, 60000);
  void run();
  return () => clearInterval(timer);
}
