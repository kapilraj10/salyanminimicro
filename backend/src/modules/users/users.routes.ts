import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { hashPassword } from "../../utils/password";
import { ApiError, ok } from "../../utils/response";
import { publicUserSelect } from "../auth/auth.service";
import { nepaliPhone } from "../auth/auth.validation";

const roleEnum = z.enum(["CUSTOMER", "ADMIN", "COUNTER_STAFF", "DRIVER", "CONDUCTOR"]);

const createUserSchema = z.object({
  name: z.string().trim().min(2),
  phone: nepaliPhone,
  email: z.email().trim().toLowerCase().optional(),
  password: z.string().min(6),
  role: roleEnum,
});

const updateUserSchema = z.object({
  name: z.string().trim().min(2).optional(),
  phone: nepaliPhone.optional(),
  email: z.email().trim().toLowerCase().nullable().optional(),
  password: z.string().min(6).optional(),
  role: roleEnum.optional(),
  isActive: z.boolean().optional(),
  isSuperAdmin: z.boolean().optional(),
});

export const usersRoutes = Router();
usersRoutes.use(requireAuth, requireRole("ADMIN"));

usersRoutes.get(
  "/",
  validate({
    query: z.object({
      role: roleEnum.optional(),
      // "staff" = everyone except customers
      group: z.enum(["staff", "customers"]).optional(),
      q: z.string().optional(),
    }),
  }),
  async (req, res) => {
    const { role, group, q } = req.query as { role?: z.infer<typeof roleEnum>; group?: string; q?: string };
    const users = await prisma.user.findMany({
      where: {
        role: role ?? (group === "staff" ? { not: "CUSTOMER" } : group === "customers" ? "CUSTOMER" : undefined),
        ...(q && {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
            { email: { contains: q, mode: "insensitive" } },
          ],
        }),
      },
      select: { ...publicUserSelect, _count: { select: { bookings: true } } },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    ok(res, users);
  },
);

usersRoutes.post("/", validate({ body: createUserSchema }), async (req, res) => {
  const { password, ...data } = req.body as z.infer<typeof createUserSchema>;
  const user = await prisma.user.create({
    data: { ...data, passwordHash: await hashPassword(password) },
    select: publicUserSelect,
  });
  ok(res, user, 201);
});

usersRoutes.patch("/:id", validate({ body: updateUserSchema }), async (req, res) => {
  const id = req.params.id as string;
  const { password, ...data } = req.body as z.infer<typeof updateUserSchema>;
  if (id === req.user!.sub && (data.role !== undefined || data.isActive !== undefined)) {
    throw new ApiError(400, "You cannot change your own role or status");
  }
  const [me, target] = await Promise.all([
    prisma.user.findUnique({ where: { id: req.user!.sub }, select: { isSuperAdmin: true, isActive: true, role: true } }),
    prisma.user.findUnique({ where: { id }, select: { isSuperAdmin: true } }),
  ]);
  const superAdmin = me?.isSuperAdmin && me.isActive && me.role === "ADMIN";
  // Otherwise an administrator could reset a super admin's password and take over the gateway settings.
  if ((target?.isSuperAdmin || data.isSuperAdmin !== undefined) && !superAdmin) {
    throw new ApiError(403, "Only a super administrator can change a super administrator");
  }
  if (id === req.user!.sub && data.isSuperAdmin === false) throw new ApiError(400, "You cannot remove your own super admin access");
  const user = await prisma.user.update({
    where: { id },
    data: { ...data, ...(password && { passwordHash: await hashPassword(password) }) },
    select: publicUserSelect,
  });
  ok(res, user);
});
