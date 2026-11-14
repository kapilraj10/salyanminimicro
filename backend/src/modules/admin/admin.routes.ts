import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { ApiError, ok } from "../../utils/response";
import { dashboardStats, nepalYmd, recentActivity, reports } from "./admin.service";

const ymd = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const adminRoutes = Router();
adminRoutes.use(requireAuth, requireRole("ADMIN"));

adminRoutes.get("/stats", async (_req, res) => ok(res, await dashboardStats()));

adminRoutes.get(
  "/activity",
  validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) }) }),
  async (req, res) => ok(res, await recentActivity((req.query as unknown as { limit: number }).limit)),
);

adminRoutes.get("/reports", validate({ query: z.object({ from: ymd.optional(), to: ymd.optional() }) }), async (req, res) => {
  const q = req.query as { from?: string; to?: string };
  const to = q.to ?? nepalYmd(new Date());
  const from = q.from ?? nepalYmd(new Date(Date.now() - 29 * 86_400_000));
  if (from > to) throw new ApiError(400, "'from' must be on or before 'to'");
  if ((Date.parse(to) - Date.parse(from)) / 86_400_000 > 366) throw new ApiError(400, "Range can be at most one year");
  ok(res, await reports(from, to));
});
