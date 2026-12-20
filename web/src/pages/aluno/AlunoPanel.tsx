import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../../api/client";

type ChapaAluno = {
  id: number;
  nome_chapa: string;
  representante: string;
  vice: string;
  votos?: number;
};

type TurmaAluno = {
  id: number;
  nome: string;
  periodo: string;
  status: "NAO_INICIADA" | "ABERTA" | "ENCERRADA";
  chapas: ChapaAluno[];
  resultado: { vencedor: string | null; empate: boolean; semVotos: boolean } | null;
};

export default function AlunoPanel() {
  const nav = useNavigate();
  const [turma, setTurma] = useState<TurmaAluno | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const token = sessionStorage.getItem("aluno_token");

  useEffect(() => {
    if (!token) { nav("/aluno/login"); return; }
    carregar();
  }, []);

  async function carregar() {
    setErr(null);
    try {
      const data = await api<TurmaAluno>("/aluno/minha-turma", {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` }
      });
      setTurma(data);
    } catch {
      setErr("Sessão expirada. Faça login novamente.");
      sessionStorage.removeItem("aluno_token");
      sessionStorage.removeItem("aluno_turma_id");
      setTimeout(() => nav("/aluno/login"), 2000);
    }
  }

  function sair() {
    sessionStorage.removeItem("aluno_token");
    sessionStorage.removeItem("aluno_turma_id");
    nav("/aluno/login");
  }

  const statusBadge = (s: TurmaAluno["status"]) => {
    if (s === "ABERTA")    return <span className="badge badge-open">ABERTA</span>;
    if (s === "ENCERRADA") return <span className="badge badge-closed">ENCERRADA</span>;
    return <span className="badge badge-wait">NÃO INICIADA</span>;
  };

  if (!turma) {
    return (
      <div className="container">
        {err
          ? <div className="error">{err}</div>
          : <div style={{ color: "var(--muted)" }}>Carregando...</div>
        }
      </div>
    );
  }

  const encerrada = turma.status === "ENCERRADA";

  return (
    <div className="container">
      {/* cabeçalho */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="row">
          <div>
            <p className="page-title" style={{ marginBottom: 2 }}>{turma.nome}</p>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              {statusBadge(turma.status)}
              <span className="page-subtitle">{turma.periodo}</span>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="btn btn-outline btn-sm" onClick={carregar}>Atualizar</button>
            <button className="btn btn-outline btn-sm" onClick={sair}>Sair</button>
          </div>
        </div>
      </div>

      {err && <div className="error" style={{ marginBottom: 12 }}>{err}</div>}

      {/* resultado — só aparece se encerrada */}
      {encerrada && turma.resultado && (
        <div className="card" style={{
          marginBottom: 16,
          borderColor: turma.resultado.empate ? "var(--accent)" : "var(--blue)",
          background: turma.resultado.empate ? "#fffbeb" : "var(--blue-muted)"
        }}>
          <div style={{ fontWeight: 800, fontSize: 18, color: "var(--blue-dark)", marginBottom: 4 }}>
            🏆 Resultado Final
          </div>
          {turma.resultado.semVotos ? (
            <strong>Sem votos</strong>
          ) : turma.resultado.empate ? (
            <div style={{ fontWeight: 700, color: "#92400e", fontSize: 16 }}>
              Empate! Nenhuma chapa venceu.
            </div>
          ) : (
            <div style={{ fontWeight: 700, color: "var(--blue-dark)", fontSize: 16 }}>
              Vencedora: <span style={{ color: "var(--blue)" }}>{turma.resultado.vencedor}</span>
            </div>
          )}
        </div>
      )}

      {/* chapas */}
      <div className="grid">
        {turma.chapas.map((c) => (
          <div key={c.id} className="col-6">
            <div className="card" style={{ height: "100%" }}>
              <div style={{ fontWeight: 800, fontSize: 17, color: "var(--blue-dark)", marginBottom: 10 }}>
                {c.nome_chapa}
              </div>
              <div style={{ fontSize: 13, color: "var(--muted)", display: "flex", flexDirection: "column", gap: 4 }}>
                <div><b style={{ color: "#374151" }}>Representante:</b> {c.representante}</div>
                <div><b style={{ color: "#374151" }}>Vice:</b> {c.vice}</div>
              </div>

              {/* votos só aparecem se encerrada */}
              {encerrada && c.votos !== undefined && (
                <div style={{
                  marginTop: 14,
                  padding: "10px 14px",
                  background: "var(--bg)",
                  borderRadius: "var(--radius-sm)",
                  fontWeight: 800,
                  fontSize: 20,
                  color: "var(--blue-dark)"
                }}>
                  {c.votos} voto{c.votos !== 1 ? "s" : ""}
                </div>
              )}

              {!encerrada && (
                <div style={{ marginTop: 14, color: "var(--muted)", fontSize: 12 }}>
                  Votos visíveis após encerramento
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {!encerrada && (
        <div style={{ marginTop: 16, color: "var(--muted)", fontSize: 13, textAlign: "center" }}>
          O resultado será exibido quando a votação for encerrada pelo mesário.
        </div>
      )}
    </div>
  );
}
