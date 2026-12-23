import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { prisma } from "../../config/database";
import type { Prisma } from "../../generated/prisma/client";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { ApiError, ok } from "../../utils/response";
import {
  cancelPending,
  enqueue,
  localDay,
  lockVehicle,
  policyFor,
  remaining,
  targetInclude,
  type Tx,
} from "./scheduler";

const router = Router();
export { router as renewalRoutes };
const admin = requireRole("ADMIN"),
  driver = requireRole("DRIVER");
router.use(requireAuth, requireRole("ADMIN", "DRIVER"), async (req, res, next) => {
  const account = await prisma.user.findFirst({
    where: { id: req.user!.sub, isActive: true, role: req.user!.role },
    select: { id: true },
  });
  if (!account) throw new ApiError(403, "Account no longer authorized");
  res.set("Cache-Control", "private, no-store");
  next();
});
const audit = (db: Tx, actorId: string, action: string, target: string, details: Prisma.InputJsonValue) =>
  db.renewalAudit.create({ data: { actorId, action, target, details } });
const driverSelect = { id: true, name: true, phone: true };
const assignment = { select: { driver: { select: driverSelect } } };
const scope = (user: Express.Request["user"]): Prisma.VehicleWhereInput =>
  user?.role === "ADMIN" ? {} : { assignment: { driverId: user!.sub } };

router.get("/", async (req, res) => {
  const staff = req.user!.role === "ADMIN";
  const policy = await policyFor(prisma);
  const today = localDay();
  const vehicles = await prisma.vehicle.findMany({
    where: scope(req.user),
    orderBy: { plateNumber: "asc" },
    select: { id: true, plateNumber: true, isActive: true, assignment, documents: { orderBy: { kind: "asc" } } },
  });
  const threshold = Math.max(0, ...policy.offsets);
  const drivers = staff
    ? await prisma.user.findMany({
        where: { role: "DRIVER", isActive: true },
        select: driverSelect,
        orderBy: { name: "asc" },
      })
    : undefined;
  ok(res, {
    today,
    drivers,
    policy: staff ? policy : undefined,
    vehicles: vehicles.map((v) => ({
      ...v,
      documents: v.documents.map((d) => {
        const days = remaining(d.expiry);
        return { ...d, days, status: days < 0 ? "EXPIRED" : days <= threshold ? "UPCOMING" : "VALID" };
      }),
    })),
  });
});

router.get("/notifications", async (req, res) => {
  const staff = req.user!.role === "ADMIN";
  const result = await prisma.renewalNotice.findMany({
    where: staff ? {} : { driverId: req.user!.sub, cancelledAt: null, document: { vehicle: scope(req.user) } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      driver: { select: { name: true } },
      document: { select: { kind: true, vehicle: { select: { plateNumber: true } } } },
      deliveries: { select: { state: true, detail: true, attempts: true, updatedAt: true } },
    },
  });
  ok(res, result);
});
router.post("/notifications/:id/read", driver, async (req, res) => {
  const where = {
    id: String(req.params.id),
    driverId: req.user!.sub,
    cancelledAt: null,
    document: { vehicle: scope(req.user) },
  };
  const result = await prisma.renewalNotice.updateMany({
    where: { ...where, readAt: null },
    data: { readAt: new Date() },
  });
  if (!result.count && !(await prisma.renewalNotice.findFirst({ where })))
    throw new ApiError(404, "Notification not found");
  ok(res, true);
});
const device = z.object({
  token: z
    .string()
    .max(255)
    .regex(/^(Expo|Exponent)PushToken\[[\w-]+\]$/),
  active: z.boolean(),
});
router.post("/devices", driver, validate({ body: device }), async (req, res) => {
  const { token, active } = req.body as z.infer<typeof device>;
  const driverId = req.user!.sub;
  if (active)
    await prisma.pushDevice.upsert({ where: { token }, create: { token, driverId }, update: { driverId, active } });
  else await prisma.pushDevice.updateMany({ where: { token, driverId }, data: { active: false } });
  ok(res, true);
});
router.get("/documents/:id/history", async (req, res) => {
  const history = await prisma.documentRevision.findMany({
    where: { documentId: String(req.params.id), document: { vehicle: scope(req.user) } },
    orderBy: { version: "desc" },
    select: { id: true, version: true, action: true, snapshot: true, createdAt: true, fileId: true },
  });
  if (!history.length) throw new ApiError(404, "Document not found");
  ok(res, history);
});
router.get("/files/:id", async (req, res) => {
  const file = await prisma.renewalFile.findFirst({
    where: { id: String(req.params.id), revisions: { some: { document: { vehicle: scope(req.user) } } } },
  });
  if (!file) throw new ApiError(404, "File not found");
  res
    .type(file.mime)
    .set("Content-Disposition", 'attachment; filename="document.' + file.mime.split("/")[1] + '"')
    .send(Buffer.from(file.bytes));
});

router.put(
  "/vehicles/:id/driver",
  admin,
  validate({ body: z.object({ driverId: z.string().min(1).nullable() }) }),
  async (req, res) => {
    const vehicleId = String(req.params.id),
      driverId = req.body.driverId as string | null;
    await prisma.$transaction(async (db) => {
      await lockVehicle(db, vehicleId);
      const old = await db.driverAssignment.findUnique({ where: { vehicleId } });
      if ((old?.driverId ?? null) === driverId) return;
      if (driverId && !(await db.user.findFirst({ where: { id: driverId, role: "DRIVER", isActive: true } })))
        throw new ApiError(400, "Invalid driver");
      await cancelPending(db, { document: { vehicleId } });
      await db.driverAssignment.deleteMany({ where: { vehicleId } });
      if (driverId) await db.driverAssignment.create({ data: { vehicleId, driverId } });
      await db.vehicleDocument.updateMany({ where: { vehicleId }, data: { cycle: { increment: 1 } } });
      await audit(db, req.user!.sub, "ASSIGN", vehicleId, { previous: old?.driverId ?? null, driverId });
    });
    ok(res, true);
  },
);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 5 * 1024 * 1024, fields: 14, fieldSize: 12000 },
}).single("file");
const record = z
  .object({
    vehicleId: z.string().min(1),
    kind: z.enum(["BILL_BOOK", "ROAD_PERMIT"]),
    number: z.string().trim().min(1).max(120),
    issued: z.iso.date(),
    expiry: z.iso.date(),
    lastRenewed: z.iso.date().optional(),
    nextRenewal: z.iso.date(),
    remarks: z.string().trim().max(2000).default(""),
    version: z.coerce.number().int().nonnegative(),
    action: z.enum(["CREATE", "EDIT", "RENEW"]),
  })
  .refine(
    (v) => v.issued <= v.expiry && (!v.lastRenewed || v.lastRenewed <= v.expiry) && v.nextRenewal >= v.issued,
    "Invalid renewal dates",
  );
router.post(
  "/documents",
  admin,
  (req, res, next) =>
    upload(req, res, (err) => next(err ? new ApiError(400, "Choose one file up to 5 MB") : undefined)),
  validate({ body: record }),
  async (req, res) => {
    const input = req.body as z.infer<typeof record>;
    const { vehicleId, kind, action, version } = input;
    const file = req.file;
    if (file) {
      const magic: Record<string, string> = {
        "image/jpeg": "ffd8ff",
        "image/png": "89504e470d0a1a0a",
        "application/pdf": "255044462d",
      };
      if (!Object.hasOwn(magic, file.mimetype) || !file.buffer.toString("hex", 0, 8).startsWith(magic[file.mimetype]))
        throw new ApiError(400, "Choose a JPEG, PNG or PDF");
    }
    const doc = await prisma.$transaction(async (db) => {
      await lockVehicle(db, vehicleId);
      const prev = await db.vehicleDocument.findUnique({ where: { vehicleId_kind: { vehicleId, kind } } });
      if ((prev?.version ?? 0) !== version || Boolean(prev) === (action === "CREATE"))
        throw new ApiError(409, "Document changed. Reload before saving.");
      const expiry = new Date(input.expiry);
      if (
        action === "RENEW" &&
        (!input.lastRenewed || input.lastRenewed > localDay() || expiry <= prev!.expiry || input.expiry < localDay())
      )
        throw new ApiError(400, "Enter the completed renewal date and a later, current expiry");
      const reset = prev && prev.expiry.getTime() !== expiry.getTime();
      if (reset) await cancelPending(db, { documentId: prev.id });
      const fileId = file
        ? (
            await db.renewalFile.create({
              data: { mime: file.mimetype, bytes: new Uint8Array(file.buffer) },
              select: { id: true },
            })
          ).id
        : action === "RENEW"
          ? null
          : prev?.fileId;
      const values = {
        number: input.number,
        issued: new Date(input.issued),
        expiry,
        lastRenewed: input.lastRenewed ? new Date(input.lastRenewed) : null,
        nextRenewal: new Date(input.nextRenewal),
        remarks: input.remarks,
        fileId,
        version: version + 1,
      };
      const saved = prev
        ? await db.vehicleDocument.update({
            where: { id: prev.id },
            data: { ...values, cycle: prev.cycle + (reset ? 1 : 0) },
          })
        : await db.vehicleDocument.create({ data: { vehicleId, kind, ...values } });
      await db.documentRevision.create({
        data: {
          documentId: saved.id,
          version: saved.version,
          actorId: req.user!.sub,
          action,
          snapshot: { ...input, version: saved.version },
          fileId: saved.fileId,
        },
      });
      await audit(db, req.user!.sub, action, saved.id, { version: saved.version, vehicleId, kind });
      return saved;
    });
    ok(res, doc);
  },
);

const template = z.object({ title: z.string().trim().min(1).max(100), message: z.string().trim().min(1).max(500) });
const policy = template.extend({
  offsets: z.array(z.number().int().min(0).max(365)).min(1).max(30),
  repeatDays: z.number().int().min(1).max(365),
});
router.put("/policy", admin, validate({ body: policy }), async (req, res) => {
  const data = req.body as z.infer<typeof policy>;
  data.offsets = [...new Set(data.offsets)].sort((a, b) => b - a);
  const [saved] = await prisma.$transaction([
    prisma.renewalPolicy.upsert({ where: { id: 1 }, create: { ...data, id: 1 }, update: data }),
    audit(prisma, req.user!.sub, "POLICY", "1", data),
  ]);
  ok(res, saved);
});
const manual = template.extend({
  documentIds: z.array(z.string().min(1)).min(1).max(100),
  requestId: z.string().min(8).max(80),
  expectedDrivers: z.record(z.string(), z.string()).optional(),
});
router.post("/reminders", admin, validate({ body: manual }), async (req, res) => {
  const input = req.body as z.infer<typeof manual>;
  const ids = [...new Set(input.documentIds)];
  const result = await prisma.$transaction(
    async (db) => {
      const targets = await db.vehicleDocument.findMany({ where: { id: { in: ids } }, select: { vehicleId: true } });
      if (targets.length !== ids.length) throw new ApiError(404, "Invalid document");
      for (const id of [...new Set(targets.map((d) => d.vehicleId))].sort()) await lockVehicle(db, id);
      const docs = await db.vehicleDocument.findMany({ where: { id: { in: ids } }, include: targetInclude });
      const notices = [];
      for (const doc of docs) {
        if (input.expectedDrivers && input.expectedDrivers[doc.id] !== doc.vehicle.assignment?.driverId)
          throw new ApiError(409, "Driver assignment changed. Refresh before sending.");
        notices.push(await enqueue(db, doc, input, "MANUAL", input.requestId));
      }
      await audit(db, req.user!.sub, "REMIND", input.requestId, { documentIds: ids, notices });
      return notices;
    },
    { timeout: 20000 },
  );
  ok(res, result);
});
router.get("/audit", admin, async (_req, res) =>
  ok(res, await prisma.renewalAudit.findMany({ orderBy: { createdAt: "desc" }, take: 200 })),
);
