import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { ok } from "../../utils/response";

const optional = z.string().trim().max(120).nullable().optional();
const counterSchema = z.object({
  name: z.string().trim().min(2).max(100),
  location: z.string().trim().min(2).max(200),
  phone: optional,
  contactPerson: optional,
  openingHours: optional,
  isActive: z.boolean().optional(),
});

export const countersRoutes = Router();

// Public: active counters (for the website footer / contact page).
countersRoutes.get("/", async (_req, res) => {
  ok(res, await prisma.counter.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }));
});

countersRoutes.use(requireAuth, requireRole("ADMIN"));

countersRoutes.get("/all", async (_req, res) => {
  ok(res, await prisma.counter.findMany({ orderBy: { createdAt: "desc" } }));
});
countersRoutes.post("/", validate({ body: counterSchema }), async (req, res) => {
  ok(res, await prisma.counter.create({ data: req.body }), 201);
});
countersRoutes.patch("/:id", validate({ body: counterSchema.partial() }), async (req, res) => {
  ok(res, await prisma.counter.update({ where: { id: req.params.id as string }, data: req.body }));
});
countersRoutes.delete("/:id", async (req, res) => {
  ok(res, await prisma.counter.delete({ where: { id: req.params.id as string } }));
});
