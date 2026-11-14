import type { NextFunction, Request, Response } from "express";
import { Prisma } from "../generated/prisma/client";
import { ApiError } from "../utils/response";

export function notFound(req: Request, _res: Response, next: NextFunction) {
  next(new ApiError(404, `Not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof ApiError) {
    return res.status(err.status).json({ success: false, message: err.message, errors: err.details });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      return res.status(409).json({ success: false, message: "A record with these details already exists" });
    }
    if (err.code === "P2025") {
      return res.status(404).json({ success: false, message: "Record not found" });
    }
  }
  console.error(err);
  return res.status(500).json({ success: false, message: "Internal server error" });
}
