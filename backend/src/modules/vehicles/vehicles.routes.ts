import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { singleImage } from "../../middleware/upload.middleware";
import { deleteMedia, uploadMedia } from "../../services/media.service";
import { ApiError, ok } from "../../utils/response";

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
});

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
  ok(
    res,
    await prisma.vehicle.findMany({ orderBy: { createdAt: "desc" }, include: { _count: { select: { trips: true } } } }),
  );
});

vehiclesRoutes.get("/:id", async (req, res) => {
  const vehicle = await prisma.vehicle.findUnique({
    where: { id: req.params.id as string },
    include: {
      _count: { select: { trips: true } },
      trips: {
        where: { departureAt: { gte: new Date(Date.now() - 7 * 86400000) } },
        orderBy: { departureAt: "asc" },
        take: 20,
        include: { route: true, _count: { select: { seats: true } } },
      },
    },
  });
  if (!vehicle) throw new ApiError(404, "Vehicle not found");
  ok(res, vehicle);
});

vehiclesRoutes.post("/", requireRole("ADMIN"), validate({ body: vehicleSchema }), async (req, res) => {
  ok(res, await prisma.vehicle.create({ data: req.body }), 201);
});

vehiclesRoutes.patch("/:id", requireRole("ADMIN"), validate({ body: vehicleSchema.partial() }), async (req, res) => {
  ok(res, await prisma.vehicle.update({ where: { id: req.params.id as string }, data: req.body }));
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
