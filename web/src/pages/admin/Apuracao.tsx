import { useEffect, useState } from "react";
import { api, authHeader, downloadWithAuth } from "../../api/client";
import type { Turma } from "../../types";

export default function AdminApuracao() {
  const [data, setData] = useState<Turma[]>([]);
  const [err, setErr] = useState<string | null>(null);

  async function carregar() {
    setErr(null);
    try {
      const resp = await api<Turma[]>("/admin/apuracao", { method: "GET", headers: authHeader() });
      setData(resp);
    } catch {
      setErr("Falha ao carregar apuração.");
    }
  }

  useEffect(() => {
    carregar();
  }, []);

  async function baixar(path: string, fallback: string) {
    try {
      await downloadWithAuth(path, fallback);
    } catch {
      setErr("Não foi possível baixar o PDF (verifique se você está logado)." );
    }
  }

  const badge = (s: Turma["status"]) => {
    if (s === "ABERTA") return <span className="badge badge-open">ABERTA</span>;
    if (s === "ENCERRADA") return <span className="badge badge-closed">ENCERRADA</span>;
    return <span className="badge badge-wait">NÃO INICIADA</span>;
  };

  return (
    <div className="container">
      <div className="row">
        <div>
          <h2 style={{ marginTop: 0 }}>Apuração (Admin)</h2>
          <div style={{ color: "var(--muted)", fontSize: 13 }}>
            A apuração final é visível apenas aqui.
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-outline" onClick={carregar}>Atualizar</button>
          <button className="btn btn-primary" onClick={() => baixar("/admin/apuracao/pdf", "apuracao-geral.pdf")}>
            Baixar PDF Geral
          </button>
        </div>
      </div>

      {err ? <div className="error" style={{ marginTop: 10 }}>{err}</div> : null}

      <div className="list" style={{ marginTop: 12 }}>
        {data.map((t) => (
          <div key={t.id} className="card">
            <div className="row">
              <div>
                <div style={{ fontWeight: 900, color: "var(--blue-dark)" }}>
                  {t.nome} — {t.periodo}
                </div>
                <div style={{ marginTop: 6, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
                  {badge(t.status)}
                  {t.semVotos ? <span className="badge">Sem votos</span> : t.empate ? <span className="badge badge-closed">EMPATE</span> : <span className="badge">Vencedora: {t.vencedor ?? "-"}</span>}
                </div>
              </div>
              <button className="btn btn-outline" onClick={() => baixar(`/admin/turmas/${t.id}/resultado.pdf`, `resultado-turma-${t.id}.pdf`)}>
                PDF da Turma
              </button>
            </div>

            <div className="grid" style={{ marginTop: 12 }}>
              {t.chapas.map((c) => (
                <div key={c.id} className="col-6">
                  <div className="card" style={{ borderColor: "var(--border)" }}>
                    <div style={{ fontWeight: 800 }}>{c.nome_chapa}</div>
                    <div style={{ color: "var(--muted)", marginTop: 6 }}>
                      <div><b>Rep:</b> {c.representante}</div>
                      <div><b>Vice:</b> {c.vice}</div>
                    </div>
                    <div style={{ marginTop: 10, fontWeight: 900, color: "var(--blue-dark)" }}>
                      {c.votos ?? 0} voto(s)
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
        {data.length === 0 ? <div style={{ color: "var(--muted)" }}>Nenhuma turma cadastrada.</div> : null}
      </div>
    </div>
  );
}
