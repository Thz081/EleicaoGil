import { Router } from "express";
import { db } from "../db.js";

export const publicRouter = Router();

// Informações públicas (sem apuração): branding e lista de turmas/chapas.
publicRouter.get("/branding", (_req, res) => {
  // Logo é servido a partir de /uploads/logo.png quando existir (admin faz upload).
  // Paleta inspirada nas cores institucionais mais comuns das escolas públicas estaduais (azul predominante).
  res.json({
    logoUrl: "/uploads/logo.png",
    colors: {
      primary: "#0033A0", // azul
      primaryDark: "#002B85",
      secondary: "#F2C200", // amarelo
      accent: "#E11D2E", // vermelho
      background: "#FFFFFF",
      muted: "#6B7280",
      border: "#E5E7EB"
    },
    footerText: "Desenvolvido pela Coordenação do Curso Técnico em Desenvolvimento de Sistemas"
  });
});

publicRouter.get("/turmas", (_req, res) => {
  const turmas = db
    .prepare("SELECT id, nome, periodo, status FROM turmas ORDER BY id")
    .all() as any[];

  const chapas = db
    .prepare(
      "SELECT id, turma_id, nome_chapa, representante, vice, avatar_url FROM chapas ORDER BY turma_id, id"
    )
    .all() as any[];

  const map = new Map<number, any[]>();
  for (const c of chapas) {
    if (!map.has(c.turma_id)) map.set(c.turma_id, []);
    map.get(c.turma_id)!.push(c);
  }

  const out = turmas.map((t) => ({
    ...t,
    chapas: map.get(t.id) || []
  }));

  res.json(out);
});
