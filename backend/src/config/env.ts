import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().default(5000),
  /** 127.0.0.1 in production so only Nginx can reach the API. */
  HOST: z.string().default("0.0.0.0"),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  DRIVE_API_URL: z.string().url().default("https://drive-api.kapilrajkc.com.np/api/v1"),
  KHALTI_ENABLED: z.enum(["true", "false", ""]).default("false").transform((v) => v === "true"),
  KHALTI_ENV: z.enum(["sandbox", "production"]).default("sandbox"),
  KHALTI_SECRET_KEY: z.string().trim().default(""),
  KHALTI_RETURN_URL: z.string().trim().default(""),
  KHALTI_WEBSITE_URL: z.string().trim().default(""),
  /** Encrypts gateway keys stored in the database. */
  PAYMENT_ENCRYPTION_KEY: z.string().refine((v) => !v || v.length >= 32, "Use at least 32 characters").default(""),
  DRIVE_API_KEY: z.string().min(1, "DRIVE_API_KEY is required for image uploads"),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment variables:", z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
