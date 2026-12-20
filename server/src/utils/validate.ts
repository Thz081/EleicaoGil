import { z } from "zod";

export const turmaStatus = z.enum(["NAO_INICIADA", "ABERTA", "ENCERRADA"]);

export const turmaCreateSchema = z.object({
  nome: z.string().min(2).max(80),
  periodo: z.string().min(1).max(40),
  chapas: z.array(
    z.object({
      nome_chapa: z.string().min(2).max(60),
      representante: z.string().min(2).max(80),
      vice: z.string().min(2).max(80),
      avatar_url: z.string().url().optional().or(z.literal("")).optional()
    })
  ).length(2)
});

export const turmaUpdateSchema = z.object({
  nome: z.string().min(2).max(80),
  periodo: z.string().min(1).max(40),
  status: turmaStatus,
  chapas: z.array(
    z.object({
      nome_chapa: z.string().min(2).max(60),
      representante: z.string().min(2).max(80),
      vice: z.string().min(2).max(80),
      avatar_url: z.string().url().optional().or(z.literal("")).optional()
    })
  ).length(2)
});

export function ensureChapasDistinctWithinTurma(chapas: { nome_chapa: string }[]) {
  const a = chapas[0].nome_chapa.trim().toLowerCase();
  const b = chapas[1].nome_chapa.trim().toLowerCase();
  if (a === b) throw new Error("As duas chapas devem ter nomes distintos dentro da turma.");
}
