import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../config/database";
import { Prisma } from "../../generated/prisma/client";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { ok } from "../../utils/response";

const text = (max: number) => z.string().trim().max(max).default("");

/** Each section is stored as one row keyed by its name. */
export const settingSchemas = {
  company: z.object({
    name: text(150),
    nameNe: text(150),
    registrationNo: text(60),
    panNo: text(60),
    address: text(250),
  }),
  contact: z.object({
    phone: text(30),
    altPhone: text(30),
    email: text(120),
    website: text(120),
    facebook: text(200),
  }),
  policies: z.object({
    cancellation: text(5000),
    terms: text(10000),
    privacy: text(10000),
  }),
  preferences: z.object({
    defaultLanguage: z.enum(["en", "ne"]).default("en"),
    cancelCutoffHours: z.coerce.number().int().min(0).max(168).default(2),
  }),
} as const;

type Section = keyof typeof settingSchemas;
const sections = Object.keys(settingSchemas) as Section[];

async function readAll() {
  const rows = await prisma.setting.findMany({ where: { key: { in: sections } } });
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  // Fill defaults for missing/partial sections.
  return Object.fromEntries(sections.map((s) => [s, settingSchemas[s].parse(byKey.get(s) ?? {})]));
}

export const settingsRoutes = Router();

// Public: the site can show company info and policies.
settingsRoutes.get("/", async (_req, res) => ok(res, await readAll()));

settingsRoutes.put(
  "/:section",
  requireAuth,
  requireRole("ADMIN"),
  validate({ params: z.object({ section: z.enum(sections as [Section, ...Section[]]) }) }),
  async (req, res) => {
    const section = req.params.section as Section;
    const value = settingSchemas[section].parse(req.body ?? {}) as Prisma.InputJsonValue;
    await prisma.setting.upsert({ where: { key: section }, update: { value }, create: { key: section, value } });
    ok(res, await readAll());
  },
);
