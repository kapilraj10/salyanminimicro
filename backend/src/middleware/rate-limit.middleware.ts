import type { NextFunction, Request, Response } from "express";
import { ApiError } from "../utils/response";

/** Fixed-window limit held in memory: the API runs as a single process (see ecosystem.config.js). */
export function rateLimit({ windowMs, max }: { windowMs: number; max: number }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [key, hit] of hits) if (hit.resetAt <= now) hits.delete(key);
    const key = req.user?.sub ?? req.ip ?? "unknown";
    let hit = hits.get(key);
    if (!hit || hit.resetAt <= now) hits.set(key, (hit = { count: 0, resetAt: now + windowMs }));
    if (++hit.count > max) {
      res.setHeader("Retry-After", Math.ceil((hit.resetAt - now) / 1000));
      throw new ApiError(429, "Too many attempts. Please wait a moment and try again.");
    }
    next();
  };
}
