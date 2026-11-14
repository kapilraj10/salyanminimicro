import type { Request, Response } from "express";
import { ok } from "../../utils/response";
import * as service from "./auth.service";

export const register = async (req: Request, res: Response) => ok(res, await service.register(req.body), 201);
export const login = async (req: Request, res: Response) => ok(res, await service.login(req.body));
export const me = async (req: Request, res: Response) => ok(res, await service.me(req.user!.sub));
