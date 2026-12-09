import express from "express";
import cors from "cors";
import { config } from "./config/env.js";
import { createApiRouter } from "./routes/api.js";

export function createApp({ dbAdapter, pgAdapter = null, blockchain }) {
  const app = express();
  const allowedOrigins = Array.isArray(config.corsOrigins)
    ? config.corsOrigins
    : [config.corsOrigin].filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
    })
  );
  app.use(express.json({ limit: "64kb" }));

  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.use("/api", createApiRouter({ dbAdapter, pgAdapter, blockchain }));

  app.use((_err, _req, res, _next) => {
    res.status(500).json({ error: "Internal server error." });
  });

  return app;
}
