import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api/client";
import type { Turma } from "../../types";

export default function AlunoLogin() {
  const nav = useNavigate();
  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [turmaId, setTurmaId] = useState<number | "">("");
  const [senha, setSenha] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api<Turma[]>("/public/turmas", { method: "GET" })
      .then(setTurmas)
      .catch(() => setErr("Não foi possível carregar as turmas."));
  }, []);

  async function entrar() {
    if (!turmaId || !senha) return;
    setErr(null);
    setLoading(true);
    try {
      const resp = await api<{ token: string; turmaId: number }>("/aluno/entrar", {
        method: "POST",
        body: JSON.stringify({ turmaId, senha })
      });
      sessionStorage.setItem("aluno_token", resp.token);
      nav("/aluno/painel");
    } catch (e: any) {
      const raw = e?.message || "";
      try {
        const j = JSON.parse(raw);
        if (j?.error === "SENHA_NAO_CONFIGURADA")
          setErr("Esta turma ainda não tem senha configurada. Fale com o admin.");
        else if (j?.error === "TOO_MANY_ATTEMPTS")
          setErr(`Muitas tentativas. Aguarde ${j.retryAfterSeconds ?? ""}s.`);
        else
          setErr("Senha incorreta.");
      } catch {
        setErr("Senha incorreta.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container">
      <div className="card" style={{ maxWidth: 480, margin: "0 auto" }}>
        <h2 style={{ marginTop: 0, color: "var(--blue-dark)" }}>Área do Aluno</h2>
        <p className="page-subtitle" style={{ marginBottom: 20 }}>
          Selecione sua turma e informe a senha para visualizar as chapas e o resultado da votação.
        </p>

        <div style={{ marginBottom: 14 }}>
          <label>Turma</label>
          <select
            className="input"
            value={turmaId}
            onChange={(e) => setTurmaId(e.target.value ? Number(e.target.value) : "")}
          >
            <option value="">Selecione sua turma...</option>
            {turmas.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nome} — {t.periodo}
              </option>
            ))}
          </select>
        </div>

        <div style={{ marginBottom: 14 }}>
          <label>Senha da turma</label>
          <input
            className="input"
            type="password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && entrar()}
            placeholder="Informe a senha"
            autoComplete="off"
          />
        </div>

        {err && <div className="error" style={{ marginBottom: 12 }}>{err}</div>}

        <button
          className="btn btn-primary"
          style={{ width: "100%" }}
          onClick={entrar}
          disabled={!turmaId || !senha || loading}
        >
          {loading ? "Entrando..." : "Entrar"}
        </button>
      </div>
    </div>
  );
}
