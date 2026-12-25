import { isDeepStrictEqual } from "node:util";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { singleImage } from "../../middleware/upload.middleware";
import { deleteMedia, uploadMedia } from "../../services/media.service";
import { ApiError, ok } from "../../utils/response";
import { broadcastSeats } from "../trips/seat-state";
import { currentLayout, inTransaction, lockVehicle, presentVehicle, saveLayout, type LayoutSync } from "./layout.service";
import { presetLayout, seatLayoutSchema, sellableSeats, type SeatLayout } from "./seat-layout";

const vehicleSchema = z.object({
  plateNumber: z.string().trim().min(3).max(30).transform((s) => s.toUpperCase()),
  type: z.enum(["MINI", "MICRO", "HIACE", "BUS"]),
  seatCapacity: z.coerce.number().int().min(1).max(60),
  name: z.string().trim().max(100).nullable().optional(),
  isAC: z.boolean().optional(),
  fuelType: z.enum(["DIESEL", "PETROL", "EV"]).optional(),
  driverName: z.string().trim().max(100).nullable().optional(),
  driverPhone: z.string().trim().max(15).nullable().optional(),
  conductorName: z.string().trim().max(100).nullable().optional(),
  conductorPhone: z.string().trim().max(15).nullable().optional(),
  isActive: z.boolean().optional(),
  seatLayout: seatLayoutSchema.optional(),
});
/** Capacity comes from the layout; a bare seatCapacity selects the preset for that many seats. */
const createVehicleSchema = vehicleSchema
  .partial({ seatCapacity: true })
  .refine((v) => v.seatLayout || v.seatCapacity, { path: ["seatLayout"], message: "Configure the seats" });
const updateVehicleSchema = vehicleSchema.partial().extend({ layoutVersion: z.number().int().optional() });

export const vehiclesRoutes = Router();

// Public: list active vehicles (shown on the home page).
vehiclesRoutes.get("/public", async (_req, res) => {
  const vehicles = await prisma.vehicle.findMany({
    where: { isActive: true },
    select: { id: true, plateNumber: true, name: true, type: true, seatCapacity: true, isAC: true, fuelType: true, imageUrl: true },
    // Vehicles with a photo first.
    orderBy: [{ imageUrl: { sort: "asc", nulls: "last" } }, { plateNumber: "asc" }],
  });
  ok(res, vehicles);
});

vehiclesRoutes.use(requireAuth, requireRole("ADMIN", "COUNTER_STAFF"));

vehiclesRoutes.get("/", async (_req, res) => {
  const vehicles = await prisma.vehicle.findMany({
    orderBy: { createdAt: "desc" },
    include: { seatLayout: true, _count: { select: { trips: true } } },
  });
  ok(res, vehicles.map(presentVehicle));
});

vehiclesRoutes.get("/:id", async (req, res) => {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: req.params.id as string },
    include: {
      seatLayout: true,
      seatLayouts: { select: { version: true, capacity: true, createdAt: true }, orderBy: { version: "desc" }, take: 20 },
      _count: { select: { trips: true } },
      trips: {
        where: { departureAt: { gte: new Date(Date.now() - 7 * 86400000) } },
        orderBy: { departureAt: "asc" },
        take: 20,
        include: { route: true, seatLayout: { select: { version: true, capacity: true } }, _count: { select: { seats: true } } },
      },
    },
  });
  if (!vehicle) throw new ApiError(404, "Vehicle not found");
  const { trips, ...rest } = vehicle;
  ok(res, {
    ...presentVehicle(rest),
    trips: trips.map(({ seatLayout, ...t }) => ({
      ...t,
      seatCapacity: seatLayout?.capacity ?? vehicle.seatCapacity,
      layoutVersion: seatLayout?.version ?? 1,
    })),
  });
});

vehiclesRoutes.post("/", requireRole("ADMIN"), validate({ body: createVehicleSchema }), async (req, res) => {
  const { seatLayout, seatCapacity, ...data } = req.body as z.infer<typeof createVehicleSchema>;
  const layout: SeatLayout = seatLayout ?? presetLayout(seatCapacity!);
  const vehicle = await inTransaction(async (tx) => {
    const { id } = await tx.vehicle.create({ data: { ...data, seatCapacity: sellableSeats(layout).length } });
    const row = await tx.seatLayout.create({
      data: { vehicleId: id, version: 1, layout, capacity: sellableSeats(layout).length, createdById: req.user!.sub },
    });
    return tx.vehicle.update({ where: { id }, data: { seatLayoutId: row.id }, include: { seatLayout: true } });
  });
  ok(res, presentVehicle(vehicle), 201);
});

vehiclesRoutes.patch("/:id", requireRole("ADMIN"), validate({ body: updateVehicleSchema }), async (req, res) => {
  const id = req.params.id as string;
  const { seatLayout, seatCapacity, layoutVersion, ...data } = req.body as z.infer<typeof updateVehicleSchema>;
  const result = await inTransaction(async (tx) => {
    let layoutSync: LayoutSync | undefined;
    if (seatLayout) {
      layoutSync = await saveLayout(tx, id, seatLayout, { baseVersion: layoutVersion, userId: req.user!.sub });
    } else if (seatCapacity) {
      // Clients without the layout builder can still pick a preset, but never discard a custom layout.
      await lockVehicle(tx, id);
      const current = await currentLayout(tx, id);
      if (current.capacity !== seatCapacity) {
        if (!isDeepStrictEqual(current.layout, presetLayout(current.capacity))) {
          throw new ApiError(400, "This vehicle has a custom seat layout. Change the layout to change its capacity.");
        }
        layoutSync = await saveLayout(tx, id, presetLayout(seatCapacity), { userId: req.user!.sub });
      }
    }
    const vehicle = await tx.vehicle.update({ where: { id }, data, include: { seatLayout: true } });
    return { ...presentVehicle(vehicle), layoutSync };
  });
  await Promise.all((result.layoutSync?.updated ?? []).map(broadcastSeats));
  ok(res, result);
});

// Soft delete: vehicles with trip history must be kept.
vehiclesRoutes.delete("/:id", requireRole("ADMIN"), async (req, res) => {
  ok(res, await prisma.vehicle.update({ where: { id: req.params.id as string }, data: { isActive: false } }));
});

// Upload or replace the vehicle's photo (multipart field `file`).
vehiclesRoutes.post("/:id/image", requireRole("ADMIN"), singleImage, async (req, res) => {
  const id = req.params.id as string;
  if (!req.file) throw new ApiError(400, "Choose an image file");
  const vehicle = await prisma.vehicle.findUnique({ where: { id } });
  if (!vehicle) throw new ApiError(404, "Vehicle not found");
  const media = await uploadMedia(req.file);
  const updated = await prisma.vehicle.update({ where: { id }, data: { imageUrl: media.publicUrl, imageMediaId: media.id } });
  if (vehicle.imageMediaId) await deleteMedia(vehicle.imageMediaId).catch((e: unknown) => console.error("Old vehicle image cleanup failed", e));
  ok(res, updated);
});

vehiclesRoutes.delete("/:id/image", requireRole("ADMIN"), async (req, res) => {
  const id = req.params.id as string;
  const vehicle = await prisma.vehicle.findUnique({ where: { id } });
  if (!vehicle) throw new ApiError(404, "Vehicle not found");
  if (vehicle.imageMediaId) await deleteMedia(vehicle.imageMediaId);
  ok(res, await prisma.vehicle.update({ where: { id }, data: { imageUrl: null, imageMediaId: null } }));
});
