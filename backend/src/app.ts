import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { allowedCorsOrigins } from "./config/cors";
import { env } from "./config/env";
import { errorHandler, notFound } from "./middleware/error.middleware";
import { apiRouter } from "./routes";

export const app = express();

// Behind Nginx in production: trust the first proxy for client IPs / protocol.
app.set("trust proxy", 1);

app.use(helmet());
app.use(
  cors({
    origin: allowedCorsOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    optionsSuccessStatus: 204,
  }),
);
app.use(express.json({ limit: "1mb" }));
if (env.NODE_ENV === "production") app.use(morgan("combined"));
else if (env.NODE_ENV !== "test") app.use(morgan("dev"));

app.use("/api", apiRouter);

app.use(notFound);
app.use(errorHandler);
