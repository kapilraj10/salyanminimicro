import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../utils/response";
import { verifyToken, type JwtPayload } from "../utils/jwt";

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

function readToken(req: Request) {
  const header = req.headers.authorization;
  return header?.startsWith("Bearer ") ? header.slice(7) : undefined;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = readToken(req);
  if (!token) throw new ApiError(401, "Authentication required");
  try {
    const { sub, role } = verifyToken(token);
    req.user = { sub, role };
  } catch {
    throw new ApiError(401, "Invalid or expired token");
  }
  next();
}

/** Attaches req.user when a valid token is present, but never rejects. */
export function optionalAuth(req: Request, _res: Response, next: NextFunction) {
  const token = readToken(req);
  if (token) {
    try {
      const { sub, role } = verifyToken(token);
      req.user = { sub, role };
    } catch {
      // ignore bad tokens on public endpoints
    }
  }
  next();
}
