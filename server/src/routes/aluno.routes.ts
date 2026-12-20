import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { verifyPassword } from "../auth/password.js";
import { checkRateLimit } from "../utils/rateLimit.js";
import { signAlunoToken, verifyToken, type AlunoTokenPayload } from "../auth/jwt.js";

export const alunoRouter = Router();

const max = Number(process.env.PIN_RATE_LIMIT_MAX || 5);
const windowSeconds = Number(process.env.PIN_RATE_LIMIT_WINDOW_SECONDS || 60);

// POST /aluno/entrar — valida senha do aluno e devolve token de leitura
alunoRouter.post("/entrar", async (req, res) => {
  const schema = z.object({
    turmaId: z.number().int().positive(),
    senha: z.string().min(1)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_BODY" });

  const { turmaId, senha } = parsed.data;
  const ip = req.ip || "";

  const rl = checkRateLimit(`aluno:${ip}:${turmaId}`, max, windowSeconds);
  if (!rl.ok) {
    const retry = Math.max(0, Math.ceil((rl.resetAt - Date.now()) / 1000));
    return res.status(429).json({ error: "TOO_MANY_ATTEMPTS", retryAfterSeconds: retry });
  }

  const turma = db
    .prepare("SELECT id, senha_aluno_hash FROM turmas WHERE id = ?")
    .get(turmaId) as any;

  if (!turma) return res.status(404).json({ error: "NOT_FOUND" });

  if (!turma.senha_aluno_hash) {
    return res.status(403).json({ error: "SENHA_NAO_CONFIGURADA" });
  }

  const ok = await verifyPassword(senha, turma.senha_aluno_hash);
  if (!ok) return res.status(401).json({ error: "INVALID_SENHA" });

  const token = signAlunoToken({ type: "aluno", turmaId });
  return res.json({ token, turmaId });
});

function getAlunoTurmaId(req: any): number | null {
  const auth = req.header("authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.substring(7) : "";
  if (!token) return null;
  try {
    const payload = verifyToken<AlunoTokenPayload>(token);
    if (payload.type !== "aluno") return null;
    return payload.turmaId;
  } catch {
    return null;
  }
}

// GET /aluno/minha-turma — chapas sempre; votos e resultado só se ENCERRADA
alunoRouter.get("/minha-turma", (req, res) => {
  const turmaId = getAlunoTurmaId(req);
  if (!turmaId) return res.status(401).json({ error: "UNAUTHENTICATED" });

  const turma = db
    .prepare("SELECT id, nome, periodo, status FROM turmas WHERE id = ?")
    .get(turmaId) as any;
  if (!turma) return res.status(404).json({ error: "NOT_FOUND" });

  const chapas = db
    .prepare("SELECT id, nome_chapa, representante, vice FROM chapas WHERE turma_id = ? ORDER BY id")
    .all(turmaId) as any[];

  // resultado bloqueado até encerramento
  if (turma.status !== "ENCERRADA") {
    return res.json({ ...turma, chapas, resultado: null });
  }

  const counts = db
    .prepare("SELECT chapa_id, COUNT(*) as votos FROM votos WHERE turma_id = ? GROUP BY chapa_id")
    .all(turmaId) as any[];

  const countMap = new Map<number, number>();
  for (const c of counts) countMap.set(c.chapa_id, Number(c.votos));

  const chapasComVotos = chapas.map((c) => ({
    ...c,
    votos: countMap.get(c.id) || 0
  }));

  const sorted = [...chapasComVotos].sort((a, b) => b.votos - a.votos);
  let vencedor: string | null = null;
  let empate = false;

  if (sorted.length === 1) {
    vencedor = sorted[0].nome_chapa;
  } else if (sorted.length >= 2) {
    empate = sorted[0].votos === sorted[1].votos;
    if (!empate) vencedor = sorted[0].nome_chapa;
  }

  return res.json({
    ...turma,
    chapas: chapasComVotos,
    resultado: { vencedor, empate }
  });
});
