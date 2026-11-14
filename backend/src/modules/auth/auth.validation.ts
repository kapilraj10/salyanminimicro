import { z } from "zod";

export const nepaliPhone = z.string().trim().regex(/^9\d{9}$/, "Enter a valid 10-digit mobile number");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name is too short").max(100),
  phone: nepaliPhone,
  email: z.email().trim().toLowerCase().optional().or(z.literal("").transform(() => undefined)),
  password: z.string().min(6, "Password must be at least 6 characters").max(100),
});

export const loginSchema = z.object({
  /** Phone number or email. */
  identifier: z.string().trim().min(1),
  password: z.string().min(1),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
