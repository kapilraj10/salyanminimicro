import type { NextFunction, Request, Response } from "express";
import { z, type ZodType } from "zod";
import { ApiError } from "../utils/response";

type Schemas = { body?: ZodType; query?: ZodType; params?: ZodType };

/** Validates and replaces req.body / req.query / req.params with parsed values. */
export const validate =
  (schemas: Schemas) => (req: Request, _res: Response, next: NextFunction) => {
    for (const key of ["body", "query", "params"] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key] ?? {});
      if (!result.success) {
        throw new ApiError(400, "Validation failed", z.flattenError(result.error).fieldErrors);
      }
      // Express 5 makes req.query a getter, so redefine instead of assigning.
      Object.defineProperty(req, key, { value: result.data, writable: true, configurable: true });
    }
    next();
  };
