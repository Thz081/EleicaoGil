import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import fs from "node:fs";
import path from "node:path";
import { authRouter } from "./routes/auth.routes.js";
import { adminRouter } from "./routes/admin.routes.js";
import { alunoRouter } from "./routes/aluno.routes.js";
import { publicRouter } from "./routes/public.routes.js";
import { urnaRouter } from "./routes/urna.routes.js";

export function createApp() {
  const app = express();
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));
  app.use(express.json({ limit: "1mb" }));

  const uploadsDir = path.resolve(process.env.UPLOADS_PATH || "./uploads");
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use("/uploads", express.static(uploadsDir));

  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.use("/auth", authRouter);
  app.use("/public", publicRouter);
  app.use("/urna", urnaRouter);
  app.use("/admin", adminRouter);
  app.use("/aluno", alunoRouter);

  return app;
}
