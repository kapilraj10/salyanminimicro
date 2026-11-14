import type { NextFunction, Request, Response } from "express";
import type { Role } from "../generated/prisma/client";
import { ApiError } from "../utils/response";

export const requireRole =
  (...roles: Role[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw new ApiError(401, "Authentication required");
    if (!roles.includes(req.user.role)) throw new ApiError(403, "You do not have permission");
    next();
  };
