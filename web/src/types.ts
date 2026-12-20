export type Chapa = {
  id: number;
  turma_id: number;
  nome_chapa: string;
  representante: string;
  vice: string;
  avatar_url?: string | null;
  votos?: number;
};

export type Turma = {
  id: number;
  nome: string;
  periodo: string;
  status: "NAO_INICIADA" | "ABERTA" | "ENCERRADA";
  pin_hint?: string | null;
  chapas: Chapa[];
  vencedor?: string | null;
  empate?: boolean;
  semVotos?: boolean;
};
