import type { Request, Response, NextFunction } from "express";
import { verifyToken, type AdminTokenPayload } from "./jwt.js";

export type AuthedRequest = Request & { admin?: AdminTokenPayload };

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const auth = req.header("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.substring(7) : "";
  if (!token) return res.status(401).json({ error: "UNAUTHENTICATED" });
  try {
    const payload = verifyToken<AdminTokenPayload>(token);
    if (payload.type !== "admin") return res.status(403).json({ error: "FORBIDDEN" });
    req.admin = payload;
    return next();
  } catch {
    return res.status(401).json({ error: "UNAUTHENTICATED" });
  }
}
