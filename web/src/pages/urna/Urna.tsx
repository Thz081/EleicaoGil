import { useEffect, useMemo, useState, useRef } from "react";
import { api } from "../../api/client";
import type { Turma } from "../../types";

type Intervalo = { cooldownSeconds: number; remainingSeconds: number };
type IniciarResp = Intervalo & { token: string; turmaId: number };

export default function Urna() {
  const voteAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const a = new Audio("/sounds/confirma-urna.mp3");
    a.preload = "auto";
    a.volume = 1.0;
    voteAudioRef.current = a;
    return () => {
      try { voteAudioRef.current?.pause(); } catch {}
      voteAudioRef.current = null;
    };
  }, []);

  const playVoteSound = () => {
    try {
      const a = voteAudioRef.current;
      if (!a) return;
      a.currentTime = 0;
      a.play().catch(() => {});
    } catch {}
  };

  const [turmas, setTurmas] = useState<Turma[]>([]);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<number | "">("");
  const [urnaToken, setUrnaToken] = useState<string | null>(null);
  const [chapaSelecionada, setChapaSelecionada] = useState<number | null>(null);

  // overlay de privacidade pós-voto
  const [enviando, setEnviando] = useState(false);
  const [votoConfirmado, setVotoConfirmado] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const [msg, setMsg] = useState<string | null>(null);

  // painel do mesário
  const [mesarioOpen, setMesarioOpen] = useState(false);
  const [mesarioPin, setMesarioPin] = useState("");

  const selected = useMemo(() => turmas.find((t) => t.id === selectedId), [turmas, selectedId]);

  async function carregar() {
    setLoading(true);
    setErro(null);
    try {
      const data = await api<Turma[]>("/public/turmas", { method: "GET" });
      setTurmas(data);
    } catch (e: any) {
      setErro(e?.message || "Falha ao carregar turmas.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { carregar(); }, []);

  const [duracao, setDuracao] = useState(0);
  const [fim, setFim] = useState(0);

  function aguardar(total: number, segundos = total) {
    setDuracao(total);
    setCooldown(segundos);
    setFim(segundos > 0 ? Date.now() + segundos * 1000 : 0);
  }

  useEffect(() => {
    if (!fim) return;
    const timer = window.setInterval(() => {
      const segundos = Math.max(0, Math.ceil((fim - Date.now()) / 1000));
      setCooldown(segundos);
      if (!segundos) {
        setVotoConfirmado(false);
        setFim(0);
      }
    }, 200);
    return () => window.clearInterval(timer);
  }, [fim]);

  async function iniciar() {
    if (!selectedId) return;
    setMsg(null);
    setErro(null);
    try {
      const resp = await api<IniciarResp>("/urna/iniciar", {
        method: "POST",
        body: JSON.stringify({ turmaId: selectedId, pin: mesarioPin })
      });
      setUrnaToken(resp.token);
      aguardar(resp.cooldownSeconds, resp.remainingSeconds);
      setMsg("Urna liberada para votação.");
      await carregar();
    } catch (e: any) {
      setErro(parseApiError(e?.message));
    }
  }

  async function confirmarVoto() {
    if (enviando || !urnaToken || cooldown > 0 || !chapaSelecionada) return;
    setErro(null);
    setMsg(null);

    setEnviando(true);

    try {
      const voto = await api<{ ok: true; cooldownSeconds: number }>("/urna/votar", {
        method: "POST",
        headers: { Authorization: `Bearer ${urnaToken}` },
        body: JSON.stringify({ chapaId: chapaSelecionada })
      });

      playVoteSound();
      setChapaSelecionada(null);
      setVotoConfirmado(voto.cooldownSeconds > 0);
      aguardar(voto.cooldownSeconds);
      await carregar();
    } catch (e: any) {
      setErro(parseApiError(e?.message));
      try {
        const parsed = JSON.parse(e?.message);
        if (parsed?.error === "UNAUTHENTICATED") {
          setUrnaToken(null);
          setChapaSelecionada(null);
          setErro("Sessão expirada. Peça ao mesário para retomar a votação.");
        }
        if (parsed?.error === "COOLDOWN") {
          setChapaSelecionada(null);
          setErro(null);
          setVotoConfirmado(false);
          aguardar(parsed.cooldownSeconds, parsed.remainingSeconds);
        }
      } catch {}
    } finally {
      setEnviando(false);
    }
  }

  async function encerrar(pin2: string) {
    if (!selectedId) return;
    setErro(null);
    setMsg(null);
    try {
      await api<{ ok: true }>("/urna/encerrar", {
        method: "POST",
        body: JSON.stringify({ turmaId: selectedId, pin: pin2 })
      });
      setUrnaToken(null);
      setChapaSelecionada(null);
      setVotoConfirmado(false);
      aguardar(0);
      setMsg("Votação encerrada.");
      await carregar();
    } catch (e: any) {
      setErro(parseApiError(e?.message));
    }
  }

  async function reiniciarSessao(pin2: string) {
    if (!selectedId) return;
    setErro(null);
    setMsg(null);
    try {
      await api<{ ok: true }>("/urna/reiniciar", {
        method: "POST",
        body: JSON.stringify({ turmaId: selectedId, pin: pin2 })
      });
      setUrnaToken(null);
      aguardar(0);
      setVotoConfirmado(false);
      setChapaSelecionada(null);
      setMsg("Sessão reiniciada. Digite o PIN novamente para liberar nova votação.");
    } catch (e: any) {
      setErro(parseApiError(e?.message));
    }
  }

  async function reabrirTurma(pin2: string) {
    if (!selectedId) return;
    setErro(null);
    setMsg(null);
    try {
      await api<{ ok: true }>("/urna/reabrir", {
        method: "POST",
        body: JSON.stringify({ turmaId: selectedId, pin: pin2 })
      });
      setUrnaToken(null);
      aguardar(0);
      setVotoConfirmado(false);
      setChapaSelecionada(null);
      setMsg("Turma reaberta. Digite o PIN e clique em 'Iniciar votação' para liberar.");
      await carregar();
    } catch (e: any) {
      setErro(parseApiError(e?.message));
    }
  }

  const statusBadge = (s: Turma["status"]) => {
    if (s === "ABERTA") return <span className="badge badge-open">ABERTA</span>;
    if (s === "ENCERRADA") return <span className="badge badge-closed">ENCERRADA</span>;
    return <span className="badge badge-wait">NÃO INICIADA</span>;
  };

  return (
    <div className="container">
      <div className="grid">
        {/* ── Seleção de turma ── */}
        <div className="col-12 card">
          <div className="row">
            <div>
              <p className="page-title" style={{ marginBottom: 2 }}>Modo Urna</p>
              <p className="page-subtitle">Eleitor: escolha a chapa e confirme. Mesário: libere e controle pelo painel.</p>
            </div>
            <button className="btn btn-outline btn-sm" onClick={carregar} disabled={loading}>
              Atualizar
            </button>
          </div>

          {erro && <div className="error" style={{ marginTop: 10 }}>{erro}</div>}
          {msg  && <div className="success" style={{ marginTop: 10 }}>{msg}</div>}

          <div style={{ marginTop: 14 }}>
            <label>Turma</label>
            <select
              className="input"
              disabled={enviando}
              value={selectedId}
              onChange={(e) => {
                const v = e.target.value;
                setSelectedId(v ? Number(v) : "");
                setUrnaToken(null);
                aguardar(0);
                setVotoConfirmado(false);
                setChapaSelecionada(null);
                setMesarioPin("");
                setMesarioOpen(false);
                setMsg(null);
                setErro(null);
              }}
            >
              <option value="">Selecione...</option>
              {turmas.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome} {t.periodo ? `(${t.periodo})` : ""} — {t.status}
                </option>
              ))}
            </select>
          </div>

          <div className="row" style={{ marginTop: 12 }}>
            <div>
              {selected ? (
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  {statusBadge(selected.status)}
                  <span style={{ color: "var(--muted)", fontSize: 13 }}>
                    {selected.chapas.length} chapa(s)
                  </span>
                </div>
              ) : (
                <span style={{ color: "var(--muted)", fontSize: 13 }}>Nenhuma turma selecionada.</span>
              )}
            </div>
            <button
              className="btn btn-outline urna-mesario"
              onClick={() => setMesarioOpen(true)}
              disabled={enviando || !selectedId}
            >
              Painel do mesário
            </button>
          </div>
        </div>

        {/* ── Chapas ── */}
        {selected && (
          <div className="col-12 card" style={{ position: "relative", overflow: "hidden" }}>

            {/* OVERLAY DE PRIVACIDADE — cobre as chapas durante o cooldown */}
            {cooldown > 0 && (
              <div style={{
                position: "absolute",
                inset: 0,
                background: "var(--surface)",
                zIndex: 10,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 12,
                borderRadius: "var(--radius)",
              }}>
                {votoConfirmado && <div style={{ fontSize: 56 }}>✅</div>}
                <div style={{ fontWeight: 800, fontSize: 22, color: "var(--blue-dark)" }}>
                  {votoConfirmado ? "Voto registrado!" : "Aguarde o próximo voto"}
                </div>
                <div style={{ color: "var(--muted)", fontSize: 14 }}>
                  Próximo eleitor em {cooldown}s…
                </div>
                <div style={{
                  width: 180,
                  height: 6,
                  background: "var(--border)",
                  borderRadius: 99,
                  overflow: "hidden",
                  marginTop: 4,
                }}>
                  <div style={{
                    height: "100%",
                    background: "var(--blue)",
                    borderRadius: 99,
                    width: `${Math.min(100, Math.max(0, cooldown / Math.max(1, duracao) * 100))}%`,
                    transition: "width 1s linear",
                  }} />
                </div>
              </div>
            )}

            <div className="row" style={{ marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0 }}>
                  Chapas — {selected.nome} {statusBadge(selected.status)}
                </h3>
                <p className="page-subtitle">Selecione UMA chapa e confirme.</p>
              </div>
            </div>

            <div className="grid">
              {selected.chapas.map((c) => {
                const isSel = chapaSelecionada === c.id;
                return (
                  <div key={c.id} className="col-6">
                    <button
                      className={`card card-select urna-chapa ${isSel ? "selected" : ""}`}
                      style={{ width: "100%" }}
                      onClick={() => setChapaSelecionada(c.id)}
                      disabled={enviando || !urnaToken || cooldown > 0 || selected.status === "ENCERRADA"}
                    >
                      <div className="urna-chapa-title">{c.nome_chapa}</div>
                      <div className="urna-chapa-body">
                        <div className="urna-cargo">Representante</div>
                        <div className="urna-nome">{c.representante}</div>
                        <div className="urna-cargo" style={{ marginTop: 10 }}>Vice</div>
                        <div className="urna-nome">{c.vice}</div>
                      </div>
                      <div className={`urna-hint ${isSel ? "sel" : ""}`}>
                        {isSel ? "✓ Selecionada" : "Toque/clique para selecionar"}
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>

            <div style={{ marginTop: 16, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              <button
                className="btn btn-primary big"
                onClick={confirmarVoto}
                disabled={enviando || !urnaToken || cooldown > 0 || selected.status === "ENCERRADA" || !chapaSelecionada}
              >
                {enviando ? "Registrando…" : "Confirmar voto"}
              </button>
              {!urnaToken && (
                <span style={{ color: "var(--muted)", fontSize: 13 }}>
                  Mesário: abra o painel e libere com o PIN.
                </span>
              )}
            </div>

            {mesarioOpen && (
              <MesarioModal
                pin={mesarioPin}
                setPin={setMesarioPin}
                onClose={() => { setMesarioOpen(false); setMesarioPin(""); }}
                sessaoAtiva={Boolean(urnaToken)}
                turmaStatus={selected.status}
                onIniciar={async () => { await iniciar(); setMesarioOpen(false); setMesarioPin(""); }}
                onReiniciar={async () => { await reiniciarSessao(mesarioPin); setMesarioOpen(false); setMesarioPin(""); }}
                onReabrir={async () => { await reabrirTurma(mesarioPin); setMesarioOpen(false); setMesarioPin(""); }}
                onEncerrar={async () => { await encerrar(mesarioPin); setMesarioOpen(false); setMesarioPin(""); }}
                canAct={Boolean(selectedId)}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function parseApiError(raw: string) {
  try {
    const j = JSON.parse(raw);
    if (j?.error === "INVALID_PIN") return "PIN inválido.";
    if (j?.error === "TURMA_NAO_ABERTA") return "Peça ao mesário para iniciar a votação.";
    if (j?.error === "TURMA_ENCERRADA") return "Esta turma está encerrada.";
    if (j?.error === "TOO_MANY_ATTEMPTS") return `Muitas tentativas. Aguarde ${j.retryAfterSeconds ?? ""}s.`;
    if (j?.error === "COOLDOWN") return `Aguarde ${j.remainingSeconds ?? ""}s para o próximo voto.`;
    return j?.error || raw;
  } catch {
    return raw;
  }
}

function MesarioModal(props: {
  pin: string;
  setPin: (v: string) => void;
  onClose: () => void;
  onIniciar: () => Promise<void>;
  onReiniciar: () => Promise<void>;
  onReabrir: () => Promise<void>;
  onEncerrar: () => Promise<void>;
  sessaoAtiva: boolean;
  canAct: boolean;
  turmaStatus: Turma["status"];
}) {
  const { pin, setPin, onClose, onIniciar, onReiniciar, onReabrir, onEncerrar, canAct, turmaStatus } = props;
  const [busy, setBusy] = useState(false);
  const emAndamento = turmaStatus === "ABERTA" && props.sessaoAtiva;
  const disabled = busy || !canAct || !pin;

  const wrap = (fn: () => Promise<void>) => async () => {
    setBusy(true);
    try { await fn(); } finally { setBusy(false); }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row" style={{ marginBottom: 14 }}>
          <div>
            <div style={{ fontWeight: 800, fontSize: 17, color: "var(--blue-dark)" }}>Painel do Mesário</div>
            <div style={{ color: "var(--muted)", fontSize: 13 }}>Digite o PIN da turma para executar ações.</div>
          </div>
          <button className="btn btn-outline btn-sm" onClick={onClose} disabled={busy}>Fechar</button>
        </div>

        <label>PIN da turma</label>
        <input
          className="input"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          type="password"
          placeholder="000000"
          inputMode="numeric"
        />

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
          <button
            className={emAndamento ? "btn btn-muted" : "btn btn-primary"}
            disabled={disabled || turmaStatus === "ENCERRADA" || emAndamento}
            onClick={wrap(onIniciar)}
          >
            {emAndamento ? "Votação em andamento" : turmaStatus === "ABERTA" ? "Retomar votação" : "Iniciar votação"}
          </button>

          <button className="btn btn-muted" disabled={disabled || !props.sessaoAtiva} onClick={wrap(onReiniciar)}>
            Reiniciar sessão
          </button>

          <button
            className="btn btn-outline"
            disabled={disabled || turmaStatus !== "ENCERRADA"}
            onClick={wrap(async () => {
              if (!window.confirm("Reabrir turma? Os votos já computados serão mantidos.")) return;
              await onReabrir();
            })}
          >
            Reabrir votação
          </button>

          <button
            className="btn btn-danger"
            disabled={disabled}
            onClick={wrap(async () => {
              if (!window.confirm("Encerrar votação? Não será mais possível votar.")) return;
              await onEncerrar();
            })}
          >
            Encerrar votação
          </button>
        </div>
      </div>
    </div>
  );
}
