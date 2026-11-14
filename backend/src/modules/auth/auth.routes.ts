import { Router } from "express";
import { requireAuth } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import * as controller from "./auth.controller";
import { loginSchema, registerSchema } from "./auth.validation";

export const authRoutes = Router();

authRoutes.post("/register", validate({ body: registerSchema }), controller.register);
authRoutes.post("/login", validate({ body: loginSchema }), controller.login);
authRoutes.get("/me", requireAuth, controller.me);
