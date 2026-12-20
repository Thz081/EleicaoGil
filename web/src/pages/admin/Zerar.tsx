import { useState } from "react";
import { api, authHeader } from "../../api/client";

export default function AdminZerar() {
  const [confirmText, setConfirmText] = useState("");
  const [password, setPassword] = useState("");
  const [adminResetPin, setAdminResetPin] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function zerar() {
    setErr(null);
    setMsg(null);

    if (confirmText !== "ZERAR ELEICAO") {
      setErr('Digite exatamente: ZERAR ELEICAO');
      return;
    }

    const ok = confirm("CONFIRMAÇÃO 1/2: Você tem certeza que deseja ZERAR TODOS OS VOTOS?");
    if (!ok) return;
    const ok2 = confirm("CONFIRMAÇÃO 2/2: Esta ação é irreversível. Confirmar novamente?");
    if (!ok2) return;

    setLoading(true);
    try {
      await api<{ ok: true }>("/admin/zerar", {
        method: "POST",
        headers: authHeader(),
        body: JSON.stringify({ confirmText, password, adminResetPin })
      });
      setMsg("Eleição zerada com sucesso (votos apagados; turmas retornaram para 'Não iniciada').");
      setPassword("");
      setAdminResetPin("");
      setConfirmText("");
    } catch (e: any) {
      setErr("Falha ao zerar (senha ou PIN administrativo inválido).");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container">
      <div className="card" style={{ borderColor: "#fecaca" }}>
        <h2 style={{ marginTop: 0, color: "#991b1b" }}>Zerar Eleição (Admin)</h2>
        <div style={{ color: "var(--muted)", fontSize: 13 }}>
          Esta ação zera todos os votos e reseta o status das turmas para <b>“Não iniciada”</b>, mantendo turmas e chapas.
          Também registra auditoria.
        </div>

        <div className="grid" style={{ marginTop: 12 }}>
          <div className="col-6">
            <label>Digite exatamente</label>
            <input
              className="input"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="ZERAR ELEICAO"
            />
          </div>
          <div className="col-6">
            <label>PIN administrativo</label>
            <input
              className="input"
              value={adminResetPin}
              onChange={(e) => setAdminResetPin(e.target.value)}
              placeholder="PIN definido na configuração"
              inputMode="numeric"
            />
          </div>

          <div className="col-12">
            <label>Senha do admin logado</label>
            <input
              className="input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Sua senha"
            />
          </div>

          {err ? <div className="col-12 error">{err}</div> : null}
          {msg ? <div className="col-12 success">{msg}</div> : null}

          <div className="col-12">
            <button className="btn btn-danger" onClick={zerar} disabled={loading}>
              ZERAR ELEIÇÃO
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
