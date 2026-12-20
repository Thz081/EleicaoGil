import { BrowserRouter, Routes, Route, Navigate, NavLink, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { api } from "./api/client";

import Urna from "./pages/urna/Urna";
import AdminLogin from "./pages/admin/Login";
import AdminTurmas from "./pages/admin/Turmas";
import AdminApuracao from "./pages/admin/Apuracao";
import AdminZerar from "./pages/admin/Zerar";
import AdminBranding from "./pages/admin/Branding";
import AlunoLogin from "../src/pages/aluno/AlunoLogin";
import AlunoPanel from "../src/pages/aluno/AlunoPanel";

function Header() {
  const loc = useLocation();
  const isAdmin = loc.pathname.startsWith("/admin");
  const token = localStorage.getItem("admin_token");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const b = await api<any>("/public/branding", { method: "GET" });
        setLogoUrl(b?.logoUrl || null);
      } catch {
        setLogoUrl(null);
      }
    })();
  }, []);

  return (
    <div className="header">
      <div className="brand">
        {logoUrl ? (
          <img
            src={logoUrl}
            alt="Logo"
            className="logo"
            onError={() => setLogoUrl(null)}
          />
        ) : (
          <div className="logo placeholder" aria-hidden />
        )}
        <div className="title">Eleição</div>
      </div>

      <div className="nav">
        <NavLink to="/urna">Urna</NavLink>
        <NavLink to="/aluno/login">Aluno</NavLink>
        <NavLink to="/admin/login">Admin</NavLink>
        {isAdmin && token ? (
          <>
            <NavLink to="/admin/turmas">Turmas</NavLink>
            <NavLink to="/admin/apuracao">Apuração</NavLink>
            <NavLink to="/admin/branding">Logo</NavLink>
            <NavLink to="/admin/zerar">Zerar</NavLink>
          </>
        ) : null}
      </div>
    </div>
  );
}

function Footer() {
  return (
    <div className="footer">
      Desenvolvido pela Coordenação do Curso Técnico em Desenvolvimento de Sistemas
    </div>
  );
}

function RequireAdmin({ children }: { children: JSX.Element }) {
  const token = localStorage.getItem("admin_token");
  if (!token) return <Navigate to="/admin/login" replace />;
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Header />
      <Routes>
        <Route path="/" element={<Navigate to="/urna" replace />} />

        <Route path="/urna" element={<Urna />} />

        <Route path="/aluno/login" element={<AlunoLogin />} />
        <Route path="/aluno/painel" element={<AlunoPanel />} />

        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin/turmas"   element={<RequireAdmin><AdminTurmas /></RequireAdmin>} />
        <Route path="/admin/apuracao" element={<RequireAdmin><AdminApuracao /></RequireAdmin>} />
        <Route path="/admin/branding" element={<RequireAdmin><AdminBranding /></RequireAdmin>} />
        <Route path="/admin/zerar"    element={<RequireAdmin><AdminZerar /></RequireAdmin>} />

        <Route path="*" element={<Navigate to="/urna" replace />} />
      </Routes>
      <Footer />
    </BrowserRouter>
  );
}
