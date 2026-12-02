import { env } from "./env";

const configuredOrigins = env.CORS_ORIGIN.split(",").map((origin) => origin.trim()).filter(Boolean);

export const allowedCorsOrigins = [
  "https://salyanminimicro.sampannatech.online",
  "http://localhost:3000",
  ...(env.NODE_ENV === "development" ? ["http://localhost:8081"] : []),
  ...configuredOrigins.filter(
    (origin) => env.NODE_ENV !== "production" || origin !== "http://localhost:8081",
  ),
];
