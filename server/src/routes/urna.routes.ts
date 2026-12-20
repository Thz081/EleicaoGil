import { Router, type Response } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { verifyPin } from "../utils/pin.js";
import { checkRateLimit } from "../utils/rateLimit.js";
import { signUrnaToken, verifyToken, type UrnaTokenPayload } from "../auth/jwt.js";
import { nowIso } from "../utils/time.js";

export const urnaRouter = Router();

const max = Number(process.env.PIN_RATE_LIMIT_MAX || 5);
const windowSeconds = Number(process.env.PIN_RATE_LIMIT_WINDOW_SECONDS || 60);
const intervalo = Number(process.env.VOTE_COOLDOWN_SECONDS?.trim() || 10);
const cooldownSeconds = Number.isSafeInteger(intervalo) && intervalo >= 0 ? intervalo : 10;

function segundosRestantes(ultimoVoto: number | null, agora: number) {
  if (!ultimoVoto) return 0;
  const decorrido = Math.max(0, agora - ultimoVoto);
  return Math.max(0, cooldownSeconds - Math.floor(decorrido / 1000));
}

function permitirTentativaPin(ip: string, turmaId: number, res: Response) {
  const limit = checkRateLimit(`pin:${ip}:${turmaId}`, max, windowSeconds);
  if (limit.ok) return true;
  const retryAfterSeconds = Math.max(0, Math.ceil((limit.resetAt - Date.now()) / 1000));
  res.set("Retry-After", String(retryAfterSeconds));
  res.status(429).json({ error: "TOO_MANY_ATTEMPTS", retryAfterSeconds });
  return false;
}

urnaRouter.post("/iniciar", async (req, res) => {
  const schema = z.object({ turmaId: z.number().int().positive(), pin: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_BODY" });

  const { turmaId, pin } = parsed.data;
  if (!permitirTentativaPin(req.ip || "", turmaId, res)) return;

  const turma = db.prepare("SELECT id, status, pin_hash FROM turmas WHERE id = ?").get(turmaId) as any;
  if (!turma) return res.status(404).json({ error: "NOT_FOUND" });
  if (turma.status === "ENCERRADA") return res.status(409).json({ error: "TURMA_ENCERRADA" });

  const ok = await verifyPin(pin, turma.pin_hash);
  if (!ok) return res.status(401).json({ error: "INVALID_PIN" });

  // Se ainda não iniciada, marca como aberta
  if (turma.status === "NAO_INICIADA") {
    db.prepare("UPDATE turmas SET status = 'ABERTA' WHERE id = ?").run(turmaId);
  }

  const token = signUrnaToken({ type: "urna", turmaId });
  const { last_vote_at } = db.prepare("SELECT last_vote_at FROM turmas WHERE id = ?")
    .get(turmaId) as { last_vote_at: number | null };
  return res.json({ token, turmaId, cooldownSeconds, remainingSeconds: segundosRestantes(last_vote_at, Date.now()) });
});

function getTurmaIdFromUrnaToken(req: any): number | null {
  const auth = req.header("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.substring(7) : "";
  if (!token) return null;
  try {
    const payload = verifyToken<UrnaTokenPayload>(token);
    if (payload.type !== "urna") return null;
    return payload.turmaId;
  } catch {
    return null;
  }
}

urnaRouter.post("/votar", (req, res) => {
  const turmaId = getTurmaIdFromUrnaToken(req);
  if (!turmaId) return res.status(401).json({ error: "UNAUTHENTICATED" });

  const schema = z.object({ chapaId: z.number().int().positive() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_BODY" });

  const turma = db.prepare("SELECT id, status, last_vote_at FROM turmas WHERE id = ?").get(turmaId) as any;
  if (!turma) return res.status(404).json({ error: "NOT_FOUND" });
  if (turma.status === "ENCERRADA") return res.status(409).json({ error: "TURMA_ENCERRADA" });
  if (turma.status !== "ABERTA") return res.status(409).json({ error: "TURMA_NAO_ABERTA" });

  const now = Date.now();
  const remainingSeconds = segundosRestantes(turma.last_vote_at, now);
  if (remainingSeconds > 0) {
    return res.status(429).json({ error: "COOLDOWN", remainingSeconds, cooldownSeconds });
  }

  const { chapaId } = parsed.data;
  const chapa = db.prepare("SELECT id, turma_id FROM chapas WHERE id = ?").get(chapaId) as any;
  if (!chapa || chapa.turma_id !== turmaId) return res.status(400).json({ error: "INVALID_CHAPA" });

  const tx = db.transaction(() => {
    db.prepare("INSERT INTO votos (turma_id, chapa_id, created_at) VALUES (?,?,?)").run(turmaId, chapaId, nowIso());
    db.prepare("UPDATE turmas SET last_vote_at = ? WHERE id = ?").run(now, turmaId);
  });
  tx();

  return res.json({ ok: true, cooldownSeconds });
});

urnaRouter.post("/encerrar", async (req, res) => {
  const schema = z.object({ turmaId: z.number().int().positive(), pin: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_BODY" });
  const { turmaId, pin } = parsed.data;
  if (!permitirTentativaPin(req.ip || "", turmaId, res)) return;

  const turma = db.prepare("SELECT id, status, pin_hash FROM turmas WHERE id = ?").get(turmaId) as any;
  if (!turma) return res.status(404).json({ error: "NOT_FOUND" });

  const ok = await verifyPin(pin, turma.pin_hash);
  if (!ok) return res.status(401).json({ error: "INVALID_PIN" });

  db.prepare("UPDATE turmas SET status = 'ENCERRADA' WHERE id = ?").run(turmaId);
  return res.json({ ok: true });
});

// Reabre uma turma encerrada (sem zerar votos). Protegido por PIN.
// Útil quando o encerramento foi feito por engano.
urnaRouter.post("/reabrir", async (req, res) => {
  const schema = z.object({ turmaId: z.number().int().positive(), pin: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_BODY" });
  const { turmaId, pin } = parsed.data;
  if (!permitirTentativaPin(req.ip || "", turmaId, res)) return;

  const turma = db.prepare("SELECT id, status, pin_hash FROM turmas WHERE id = ?").get(turmaId) as any;
  if (!turma) return res.status(404).json({ error: "NOT_FOUND" });

  const ok = await verifyPin(pin, turma.pin_hash);
  if (!ok) return res.status(401).json({ error: "INVALID_PIN" });

  // Reabre SEM liberar imediatamente.
  // Motivo: no front o mesário precisa clicar em "Iniciar votação" para gerar um novo URNA_TOKEN.
  // Se colocarmos como ABERTA aqui, o front entende que já está em andamento e desabilita o botão.
  db.prepare("UPDATE turmas SET status = 'NAO_INICIADA', last_vote_at = NULL WHERE id = ?").run(turmaId);
  return res.json({ ok: true });
});

urnaRouter.post("/reiniciar", async (req, res) => {
  const schema = z.object({ turmaId: z.number().int().positive(), pin: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_BODY" });
  const { turmaId, pin } = parsed.data;
  if (!permitirTentativaPin(req.ip || "", turmaId, res)) return;

  const turma = db.prepare("SELECT id, pin_hash FROM turmas WHERE id = ?").get(turmaId) as any;
  if (!turma) return res.status(404).json({ error: "NOT_FOUND" });

  const ok = await verifyPin(pin, turma.pin_hash);
  if (!ok) return res.status(401).json({ error: "INVALID_PIN" });

  // não zera votos, apenas sinaliza para UI
  return res.json({ ok: true });
});
