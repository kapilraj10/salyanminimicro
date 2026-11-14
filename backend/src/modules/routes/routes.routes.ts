import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { ApiError, ok } from "../../utils/response";

const place = z.string().trim().min(2).max(60).transform((s) => s.toLowerCase());

const routeFields = z.object({
  origin: place,
  destination: place,
  stops: z.array(place).max(20).default([]),
  distanceKm: z.coerce.number().int().positive().nullable().optional(),
  durationMinutes: z.coerce.number().int().positive(),
  baseFare: z.coerce.number().int().positive(),
  isActive: z.boolean().optional(),
});
const differ = (r: { origin?: string; destination?: string }) => !r.origin || !r.destination || r.origin !== r.destination;
const routeSchema = routeFields.refine(differ, { path: ["destination"], message: "Origin and destination must differ" });
const routeUpdateSchema = routeFields
  .partial()
  .refine(differ, { path: ["destination"], message: "Origin and destination must differ" });

export const routesRoutes = Router();

// Public: active routes, with how many trips are scheduled today onward.
routesRoutes.get("/", async (_req, res) => {
  const routes = await prisma.route.findMany({
    where: { isActive: true },
    orderBy: [{ origin: "asc" }, { destination: "asc" }],
    include: {
      _count: { select: { trips: { where: { status: "SCHEDULED", departureAt: { gte: new Date() } } } } },
    },
  });
  ok(res, routes);
});

// Public: every place that appears on an active route.
routesRoutes.get("/places", async (_req, res) => {
  const routes = await prisma.route.findMany({ where: { isActive: true }, select: { origin: true, destination: true } });
  const places = [...new Set(routes.flatMap((r) => [r.origin, r.destination]))].sort();
  ok(res, places);
});

routesRoutes.get("/all", requireAuth, requireRole("ADMIN", "COUNTER_STAFF"), async (_req, res) => {
  ok(
    res,
    await prisma.route.findMany({ orderBy: { createdAt: "desc" }, include: { _count: { select: { trips: true } } } }),
  );
});

routesRoutes.post("/", requireAuth, requireRole("ADMIN"), validate({ body: routeSchema }), async (req, res) => {
  ok(res, await prisma.route.create({ data: req.body }), 201);
});

routesRoutes.patch("/:id", requireAuth, requireRole("ADMIN"), validate({ body: routeUpdateSchema }), async (req, res) => {
  ok(res, await prisma.route.update({ where: { id: req.params.id as string }, data: req.body }));
});

routesRoutes.delete("/:id", requireAuth, requireRole("ADMIN"), async (req, res) => {
  const id = req.params.id as string;
  const tripCount = await prisma.trip.count({ where: { routeId: id } });
  if (tripCount > 0) {
    // Keep history: deactivate instead of deleting.
    ok(res, await prisma.route.update({ where: { id }, data: { isActive: false } }));
    return;
  }
  const deleted = await prisma.route.delete({ where: { id } }).catch(() => null);
  if (!deleted) throw new ApiError(404, "Route not found");
  ok(res, deleted);
});
