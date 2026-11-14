import type { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ApiError } from "../utils/response";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED.includes(file.mimetype)) cb(null, true);
    else cb(new ApiError(400, "Only JPG, PNG, WEBP, GIF or AVIF images are allowed"));
  },
});

/** Accepts one optional image in the `file` field; multer errors become 400s. */
export const singleImage = (req: Request, res: Response, next: NextFunction) =>
  upload.single("file")(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      return next(new ApiError(400, err.code === "LIMIT_FILE_SIZE" ? "Image must be 5 MB or smaller" : err.message));
    }
    next(err);
  });
