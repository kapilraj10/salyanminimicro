import { Router } from "express";
import { singleImage } from "../../middleware/upload.middleware";
import { z } from "zod";
import { prisma } from "../../config/database";
import { requireAuth } from "../../middleware/auth.middleware";
import { requireRole } from "../../middleware/role.middleware";
import { validate } from "../../middleware/validate.middleware";
import { deleteMedia, uploadMedia } from "../../services/media.service";
import { ApiError, ok } from "../../utils/response";

const placement = z.enum(["HERO", "GALLERY", "VEHICLE", "OTHER"]);
// Multipart fields arrive as strings, hence the coercions.
const bool = z.union([z.boolean(), z.enum(["true", "false"]).transform((v) => v === "true")]);
const metaSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  caption: z.string().trim().max(300).optional().transform((v) => v || null),
  placement: placement.default("GALLERY"),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: bool.optional(),
});

export const imagesRoutes = Router();

// Public: active images, optionally for one placement.
imagesRoutes.get("/", validate({ query: z.object({ placement: placement.optional() }) }), async (req, res) => {
  const { placement: p } = req.query as { placement?: z.infer<typeof placement> };
  const images = await prisma.siteImage.findMany({
    where: { isActive: true, placement: p },
    select: { id: true, title: true, caption: true, placement: true, url: true, sortOrder: true },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "desc" }],
  });
  ok(res, images);
});

imagesRoutes.use(requireAuth, requireRole("ADMIN"));

imagesRoutes.get("/all", async (_req, res) => {
  ok(res, await prisma.siteImage.findMany({ orderBy: [{ placement: "asc" }, { sortOrder: "asc" }, { createdAt: "desc" }] }));
});

imagesRoutes.post("/", singleImage, validate({ body: metaSchema }), async (req, res) => {
  if (!req.file) throw new ApiError(400, "Choose an image file");
  const media = await uploadMedia(req.file);
  try {
    const image = await prisma.siteImage.create({
      data: { ...req.body, mediaId: media.id, url: media.publicUrl, mimeType: media.mimeType ?? req.file.mimetype, size: media.size ?? req.file.size },
    });
    ok(res, image, 201);
  } catch (err) {
    await deleteMedia(media.id).catch(() => undefined); // don't leave orphaned files
    throw err;
  }
});

// Update details and/or replace the file (send a new `file` to replace).
imagesRoutes.patch("/:id", singleImage, validate({ body: metaSchema.partial() }), async (req, res) => {
  const id = req.params.id as string;
  const existing = await prisma.siteImage.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Image not found");

  if (!req.file) {
    ok(res, await prisma.siteImage.update({ where: { id }, data: req.body }));
    return;
  }
  const media = await uploadMedia(req.file);
  const image = await prisma.siteImage.update({
    where: { id },
    data: { ...req.body, mediaId: media.id, url: media.publicUrl, mimeType: media.mimeType ?? req.file.mimetype, size: media.size ?? req.file.size },
  });
  await deleteMedia(existing.mediaId).catch((e: unknown) => console.error("Old image cleanup failed", e));
  ok(res, image);
});

imagesRoutes.delete("/:id", async (req, res) => {
  const id = req.params.id as string;
  const existing = await prisma.siteImage.findUnique({ where: { id } });
  if (!existing) throw new ApiError(404, "Image not found");
  await deleteMedia(existing.mediaId);
  ok(res, await prisma.siteImage.delete({ where: { id } }));
});
