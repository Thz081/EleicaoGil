import { Router } from "express";
import { z } from "zod";
import multer from "multer";
import fs from "fs";
import path from "path";
import { db } from "../db.js";
import { requireAdmin, type AuthedRequest } from "../auth/middleware.js";
import { nowIso } from "../utils/time.js";
import { generatePin6, hashPin } from "../utils/pin.js";
import { hashPassword, verifyPassword } from "../auth/password.js";
import { createPdf, header as pdfHeader, section, line, setPdfHeaders } from "../pdf/pdf.js";

export const adminRouter = Router();

adminRouter.use(requireAdmin);

function audit(req: AuthedRequest, acao: string, detalhes?: string) {
  db.prepare(
    "INSERT INTO auditoria (admin_id, acao, detalhes, created_at, ip, user_agent) VALUES (?,?,?,?,?,?)"
  ).run(
    req.admin?.adminId || null,
    acao,
    detalhes || null,
    nowIso(),
    req.ip || null,
    req.header("user-agent") || null
  );
}

adminRouter.get("/turmas", (_req, res) => {
  const turmas = db
    .prepare("SELECT id, nome, periodo, status, pin_hint FROM turmas ORDER BY id")
    .all() as any[];
  const chapas = db
    .prepare("SELECT id, turma_id, nome_chapa, representante, vice, avatar_url FROM chapas ORDER BY turma_id, id")
    .all() as any[];
  const map = new Map<number, any[]>();
  for (const c of chapas) {
    if (!map.has(c.turma_id)) map.set(c.turma_id, []);
    map.get(c.turma_id)!.push(c);
  }
  res.json(turmas.map((t) => ({ ...t, chapas: map.get(t.id) || [] })));
});

const chapaSchema = z.object({
  nome_chapa:    z.string().min(1),
  representante: z.string().min(1),
  vice:          z.string().min(1),
  avatar_url:    z.string().url().optional().nullable()
});

adminRouter.post("/turmas", async (req: AuthedRequest, res) => {
  const schema = z.object({
    nome:        z.string().min(1),
    periodo:     z.string().min(1),
    senha_aluno: z.string().min(3).max(40),
    chapas:      z.array(chapaSchema).min(1).max(10)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_BODY" });

  const { nome, periodo, senha_aluno, chapas } = parsed.data;

  const names = chapas.map((c) => c.nome_chapa.trim().toLowerCase());
  if (new Set(names).size !== names.length)
    return res.status(400).json({ error: "CHAPAS_DUPLICADAS" });

  const pin = generatePin6();
  const pinHash = await hashPin(pin);
  const senhaHash = await hashPassword(senha_aluno);

  const tx = db.transaction(() => {
    const info = db
      .prepare(
        "INSERT INTO turmas (nome, periodo, status, pin_hash, pin_hint, senha_aluno_hash, created_at) VALUES (?,?,?,?,?,?,?)"
      )
      .run(nome, periodo, "NAO_INICIADA", pinHash, null, senhaHash, nowIso());
    const turmaId = Number(info.lastInsertRowid);
    const stmt = db.prepare(
      "INSERT INTO chapas (turma_id, nome_chapa, representante, vice, avatar_url, created_at) VALUES (?,?,?,?,?,?)"
    );
    for (const c of chapas) {
      stmt.run(turmaId, c.nome_chapa, c.representante, c.vice, c.avatar_url ?? null, nowIso());
    }
    return turmaId;
  });

  const turmaId = tx();
  audit(req, "CRIAR_TURMA", `turmaId=${turmaId}`);
  return res.status(201).json({ id: turmaId, pin });
});

adminRouter.put("/turmas/:id", async (req: AuthedRequest, res) => {
  const turmaId = Number(req.params.id);
  if (!Number.isFinite(turmaId)) return res.status(400).json({ error: "INVALID_ID" });

  const schema = z.object({
    nome:        z.string().min(1),
    periodo:     z.string().min(1),
    status:      z.enum(["NAO_INICIADA", "ABERTA", "ENCERRADA"]),
    senha_aluno: z.string().min(3).max(40).optional(),
    chapas:      z.array(chapaSchema).min(1).max(10)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_BODY" });
  const { nome, periodo, status, senha_aluno, chapas } = parsed.data;

  const names = chapas.map((c) => c.nome_chapa.trim().toLowerCase());
  if (new Set(names).size !== names.length)
    return res.status(400).json({ error: "CHAPAS_DUPLICADAS" });

  const senhaHash = senha_aluno ? await hashPassword(senha_aluno) : null;

  const tx = db.transaction(() => {
    const turma = db.prepare("SELECT id FROM turmas WHERE id=?").get(turmaId);
    if (!turma) return "NOT_FOUND";

    const temVotos = Boolean(db.prepare("SELECT 1 FROM votos WHERE turma_id=? LIMIT 1").get(turmaId));
    if (temVotos) {
      const atuais = db.prepare(
        "SELECT nome_chapa, representante, vice, avatar_url FROM chapas WHERE turma_id=?"
      ).all(turmaId) as Array<z.infer<typeof chapaSchema>>;
      const mesmasChapas = atuais.length === chapas.length && chapas.every((chapa) =>
        atuais.some((atual) => atual.nome_chapa === chapa.nome_chapa &&
          atual.representante === chapa.representante && atual.vice === chapa.vice &&
          atual.avatar_url === (chapa.avatar_url ?? null))
      );
      if (!mesmasChapas) return "CHAPAS_COM_VOTOS";
    }

    if (senhaHash) {
      db.prepare("UPDATE turmas SET nome=?, periodo=?, status=?, senha_aluno_hash=? WHERE id=?")
        .run(nome, periodo, status, senhaHash, turmaId);
    } else {
      db.prepare("UPDATE turmas SET nome=?, periodo=?, status=? WHERE id=?")
        .run(nome, periodo, status, turmaId);
    }

    if (!temVotos) {
      db.prepare("DELETE FROM chapas WHERE turma_id=?").run(turmaId);
      const stmt = db.prepare(
        "INSERT INTO chapas (turma_id, nome_chapa, representante, vice, avatar_url, created_at) VALUES (?,?,?,?,?,?)"
      );
      for (const c of chapas) {
        stmt.run(turmaId, c.nome_chapa, c.representante, c.vice, c.avatar_url ?? null, nowIso());
      }
    }
    return "OK";
  });

  const result = tx.immediate();
  if (result === "NOT_FOUND") return res.status(404).json({ error: result });
  if (result === "CHAPAS_COM_VOTOS") return res.status(409).json({ error: result });
  audit(req, "ATUALIZAR_TURMA", `turmaId=${turmaId}`);
  res.json({ ok: true });
});

adminRouter.delete("/turmas/:id", (req: AuthedRequest, res) => {
  const turmaId = Number(req.params.id);
  if (!Number.isFinite(turmaId)) return res.status(400).json({ error: "INVALID_ID" });
  db.prepare("DELETE FROM turmas WHERE id=?").run(turmaId);
  audit(req, "DELETAR_TURMA", `turmaId=${turmaId}`);
  res.json({ ok: true });
});

adminRouter.post("/turmas/:id/regen-pin", async (req: AuthedRequest, res) => {
  const turmaId = Number(req.params.id);
  if (!Number.isFinite(turmaId)) return res.status(400).json({ error: "INVALID_ID" });
  const pin = generatePin6();
  const pinHash = await hashPin(pin);
  db.prepare("UPDATE turmas SET pin_hash=?, pin_hint=NULL WHERE id=?").run(pinHash, turmaId);
  audit(req, "REGERAR_PIN", `turmaId=${turmaId}`);
  res.json({ pin });
});

function apuracaoData() {
  const turmas = db.prepare("SELECT id, nome, periodo, status FROM turmas ORDER BY id").all() as any[];
  const chapas = db
    .prepare("SELECT id, turma_id, nome_chapa, representante, vice FROM chapas ORDER BY turma_id, id")
    .all() as any[];
  const counts = db
    .prepare("SELECT turma_id, chapa_id, COUNT(*) as votos FROM votos GROUP BY turma_id, chapa_id")
    .all() as any[];

  const countMap = new Map<string, number>();
  for (const c of counts) countMap.set(`${c.turma_id}:${c.chapa_id}`, Number(c.votos));

  const chapasByTurma = new Map<number, any[]>();
  for (const c of chapas) {
    const votos = countMap.get(`${c.turma_id}:${c.id}`) || 0;
    if (!chapasByTurma.has(c.turma_id)) chapasByTurma.set(c.turma_id, []);
    chapasByTurma.get(c.turma_id)!.push({ ...c, votos });
  }

  return turmas.map((t) => {
    const cs = chapasByTurma.get(t.id) || [];
    const sorted = [...cs].sort((a, b) => b.votos - a.votos);
    let vencedor: string | null = null;
    let empate = false;
    if (sorted.length === 1) {
      vencedor = sorted[0].nome_chapa;
    } else if (sorted.length >= 2) {
      empate = sorted[0].votos === sorted[1].votos;
      if (!empate) vencedor = sorted[0].nome_chapa;
    }
    return { ...t, chapas: cs, vencedor, empate };
  });
}

adminRouter.get("/apuracao", (_req, res) => res.json(apuracaoData()));

adminRouter.get("/apuracao/pdf", (req: AuthedRequest, res) => {
  const data = apuracaoData();
  setPdfHeaders(res, "apuracao-geral.pdf");
  const doc = createPdf();
  doc.pipe(res);
  pdfHeader(doc, "Apuração Geral");
  for (const t of data) {
    section(doc, `${t.nome} — ${t.periodo} (${t.status})`);
    for (const c of t.chapas) doc.fontSize(11).text(`${c.nome_chapa}: ${c.votos} voto(s)`);
    if (t.empate) doc.fontSize(11).text("Resultado: EMPATE");
    else doc.fontSize(11).text(`Vencedora: ${t.vencedor ?? "-"}`);
    line(doc);
  }
  doc.end();
  audit(req, "GERAR_PDF_APURACAO_GERAL");
});

adminRouter.get("/turmas/:id/resultado.pdf", (req: AuthedRequest, res) => {
  const turmaId = Number(req.params.id);
  const data = apuracaoData().find((t: any) => t.id === turmaId);
  if (!data) return res.status(404).json({ error: "NOT_FOUND" });

  setPdfHeaders(res, `resultado-turma-${turmaId}.pdf`);
  const doc = createPdf();
  doc.pipe(res);
  pdfHeader(doc, `Resultado — ${data.nome}`);
  doc.fontSize(11).text(`Período: ${data.periodo}`);
  doc.text(`Status: ${data.status}`);
  line(doc);
  section(doc, "Votos por Chapa");
  for (const c of data.chapas)
    doc.fontSize(11).text(`${c.nome_chapa} (${c.representante} / ${c.vice}): ${c.votos}`);
  line(doc);
  if (data.empate) doc.fontSize(12).text("Resultado: EMPATE");
  else doc.fontSize(12).text(`Vencedora: ${data.vencedor ?? "-"}`);
  doc.end();
  audit(req, "GERAR_PDF_TURMA", `turmaId=${turmaId}`);
});

adminRouter.post("/zerar", async (req: AuthedRequest, res) => {
  const schema = z.object({
    confirmText:   z.string().min(1),
    password:      z.string().min(1),
    adminResetPin: z.string().min(1)
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "INVALID_BODY" });

  const { confirmText, password, adminResetPin } = parsed.data;
  if (confirmText !== "ZERAR ELEICAO") return res.status(400).json({ error: "CONFIRM_TEXT_INVALID" });

  const requiredPin = process.env.ADMIN_RESET_PIN;
  if (!requiredPin?.trim()) return res.status(503).json({ error: "RESET_NOT_CONFIGURED" });
  if (adminResetPin !== requiredPin) return res.status(401).json({ error: "RESET_PIN_INVALID" });

  const adminRow = db.prepare("SELECT password_hash FROM admins WHERE id = ?").get(req.admin!.adminId) as any;
  if (!adminRow) return res.status(401).json({ error: "UNAUTHENTICATED" });
  const okPwd = await verifyPassword(password, adminRow.password_hash);
  if (!okPwd) return res.status(401).json({ error: "PASSWORD_INVALID" });

  db.transaction(() => {
    db.prepare("DELETE FROM votos").run();
    db.prepare("UPDATE turmas SET status='NAO_INICIADA', last_vote_at=NULL").run();
  })();

  audit(req, "ZERAR_ELEICAO", "Todos os votos zerados; turmas resetadas.");
  res.json({ ok: true });
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024 } });

adminRouter.post("/branding/logo", upload.single("file"), (req: AuthedRequest, res) => {
  const f = req.file;
  if (!f) return res.status(400).json({ error: "NO_FILE" });
  if (!["image/png", "image/jpeg", "image/webp"].includes(f.mimetype))
    return res.status(400).json({ error: "INVALID_FILE_TYPE" });

  const uploadsDir = process.env.UPLOADS_PATH || "./uploads";
  if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });
  fs.writeFileSync(path.join(uploadsDir, "logo.png"), f.buffer);

  audit(req, "ATUALIZAR_LOGO", `size=${f.size};mime=${f.mimetype}`);
  res.json({ ok: true, logoUrl: "/uploads/logo.png" });
});
