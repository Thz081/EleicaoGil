import { useState } from "react";
import { api } from "../../api/client";
import { useNavigate } from "react-router-dom";

export default function AdminLogin() {
  const nav = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function login() {
    setErr(null);
    setLoading(true);
    try {
      const resp = await api<{ token: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ username, password })
      });
      localStorage.setItem("admin_token", resp.token);
      nav("/admin/turmas");
    } catch (e: any) {
      setErr("Login inválido.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container">
      <div className="card" style={{ maxWidth: 520, margin: "0 auto" }}>
        <h2 style={{ marginTop: 0 }}>Login Administrativo</h2>
        <div style={{ color: "var(--muted)", fontSize: 13 }}>
          Use a conta administrativa configurada para esta instalação.
        </div>

        <div style={{ marginTop: 14 }}>
          <label>Usuário</label>
          <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>

        <div style={{ marginTop: 10 }}>
          <label>Senha</label>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {err ? <div className="error" style={{ marginTop: 10 }}>{err}</div> : null}

        <button className="btn btn-primary" style={{ width: "100%", marginTop: 12 }} onClick={login} disabled={loading}>
          Entrar
        </button>

        <button
          className="btn btn-outline"
          style={{ width: "100%", marginTop: 10 }}
          onClick={() => {
            localStorage.removeItem("admin_token");
            nav("/urna");
          }}
        >
          Voltar para Urna
        </button>
      </div>
    </div>
  );
}
