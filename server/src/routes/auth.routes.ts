import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { verifyPassword } from "../auth/password.js";
import { signAdminToken } from "../auth/jwt.js";
import { checkRateLimit } from "../utils/rateLimit.js";

export const authRouter = Router();

authRouter.post("/login", async (req, res) => {
  const schema = z.object({ username: z.string().min(1), password: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_BODY" });

  const limit = checkRateLimit(`admin-login:${req.ip || ""}`, 10, 60);
  if (!limit.ok) {
    const retryAfterSeconds = Math.max(0, Math.ceil((limit.resetAt - Date.now()) / 1000));
    res.set("Retry-After", String(retryAfterSeconds));
    return res.status(429).json({ error: "TOO_MANY_ATTEMPTS", retryAfterSeconds });
  }

  const { username, password } = parsed.data;
  const admin = db.prepare("SELECT id, username, password_hash FROM admins WHERE username = ?").get(username) as any;
  if (!admin) return res.status(401).json({ error: "INVALID_CREDENTIALS" });

  const ok = await verifyPassword(password, admin.password_hash);
  if (!ok) return res.status(401).json({ error: "INVALID_CREDENTIALS" });

  const token = signAdminToken({ type: "admin", adminId: admin.id, username: admin.username });
  return res.json({ token, admin: { id: admin.id, username: admin.username } });
});
