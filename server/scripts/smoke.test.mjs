import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import test from "node:test";

test("fluxo escolar: abertura, voto, apuração, edição e relatório", async () => {
  process.env.DATABASE_PATH = ":memory:";
  process.env.JWT_SECRET = randomBytes(32).toString("hex");
  process.env.ADMIN_RESET_PIN = "";
  process.env.VOTE_COOLDOWN_SECONDS = "15";
  process.env.PIN_RATE_LIMIT_MAX = "5";
  process.env.PIN_RATE_LIMIT_WINDOW_SECONDS = "60";
  process.env.UPLOADS_PATH = await mkdtemp(join(tmpdir(), "eleicaogil-smoke-"));

  const { createApp } = await import("../dist/app.js");
  const { db, initDb } = await import("../dist/db.js");
  const { hashPassword } = await import("../dist/auth/password.js");

  initDb();
  const password = randomBytes(18).toString("hex");
  db.prepare("INSERT INTO admins (username, password_hash, created_at) VALUES (?, ?, ?)")
    .run("admin-teste", await hashPassword(password), new Date().toISOString());

  const server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");

  async function json(path, expected, { method = "GET", data, token } = {}) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method,
      headers: {
        ...(data && { "Content-Type": "application/json" }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: data && JSON.stringify(data),
    });
    assert.equal(response.status, expected, `${method} ${path}`);
    return response.json();
  }

  try {
    assert.deepEqual(await json("/health", 200), { ok: true });
    await json("/admin/apuracao", 401);
    const { token: admin } = await json("/auth/login", 200, {
      method: "POST", data: { username: "admin-teste", password },
    });

    const chapas = [
      { nome_chapa: "Chapa A", representante: "Representante A", vice: "Vice A" },
      { nome_chapa: "Chapa B", representante: "Representante B", vice: "Vice B" },
    ];
    const dadosTurma = { nome: "Turma de teste", periodo: "2026", senha_aluno: "aluno-teste", chapas };
    const { id: turmaId, pin } = await json("/admin/turmas", 201, {
      method: "POST", token: admin, data: dadosTurma,
    });
    assert.match(pin, /^\d{6}$/);
    const [turma] = await json("/public/turmas", 200);
    const [{ id: chapaId }] = turma.chapas;
    const controle = { turmaId, pin };
    const { token: aluno } = await json("/aluno/entrar", 200, {
      method: "POST", data: { turmaId, senha: dadosTurma.senha_aluno },
    });
    const { token: urna, remainingSeconds } = await json("/urna/iniciar", 200, { method: "POST", data: controle });
    assert.equal(remainingSeconds, 0);
    const voto = await json("/urna/votar", 200, { method: "POST", token: urna, data: { chapaId } });
    assert.equal(voto.cooldownSeconds, 15);
    await json("/urna/reiniciar", 200, { method: "POST", data: controle });
    const retomada = await json("/urna/iniciar", 200, { method: "POST", data: controle });
    assert.ok(retomada.remainingSeconds > 0 && retomada.remainingSeconds <= 15);
    const espera = await json("/urna/votar", 429, {
      method: "POST", token: retomada.token, data: { chapaId },
    });
    assert.equal(espera.error, "COOLDOWN");
    assert.equal(espera.cooldownSeconds, 15);
    assert.ok(espera.remainingSeconds > 0 && espera.remainingSeconds <= retomada.remainingSeconds);
    assert.equal((await json("/aluno/minha-turma", 200, { token: aluno })).resultado, null);

    const edit = { ...dadosTurma, nome: "Turma revisada", status: "ABERTA" };
    await json(`/admin/turmas/${turmaId}`, 200, { method: "PUT", token: admin, data: edit });
    assert.equal((await json(`/admin/turmas/${turmaId}`, 409, {
      method: "PUT", token: admin, data: { ...edit, chapas: [chapas[1]] },
    })).error, "CHAPAS_COM_VOTOS");
    await json("/urna/encerrar", 200, { method: "POST", data: controle });
    const resultado = await json("/aluno/minha-turma", 200, { token: aluno });
    assert.equal(resultado.resultado.vencedor, "Chapa A");
    assert.equal(resultado.chapas.find((chapa) => chapa.id === chapaId).votos, 1);

    const pdf = await fetch(`http://127.0.0.1:${server.address().port}/admin/apuracao/pdf`, {
      headers: { Authorization: `Bearer ${admin}` },
    });
    assert.equal(pdf.status, 200);
    assert.match(pdf.headers.get("content-type"), /^application\/pdf\b/);
    assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 4).toString(), "%PDF");

    assert.equal((await json("/admin/zerar", 503, {
      method: "POST", token: admin, data: { confirmText: "ZERAR ELEICAO", password, adminResetPin: "teste" },
    })).error, "RESET_NOT_CONFIGURED");
    await json("/urna/reabrir", 200, { method: "POST", data: controle });
    assert.equal((await json("/urna/votar", 409, {
      method: "POST", token: urna, data: { chapaId },
    })).error, "TURMA_NAO_ABERTA");
    const [apuracao] = await json("/admin/apuracao", 200, { token: admin });
    assert.equal(apuracao.chapas.find((chapa) => chapa.id === chapaId).votos, 1);

    const vazia = await json("/admin/turmas", 201, {
      method: "POST", token: admin,
      data: { ...dadosTurma, nome: "Turma sem votos", chapas: chapas.slice(0, 1) },
    });
    const controleVazia = { turmaId: vazia.id, pin: vazia.pin };
    const consulta = await json("/aluno/entrar", 200, {
      method: "POST", data: { turmaId: vazia.id, senha: dadosTurma.senha_aluno },
    });
    await json("/urna/iniciar", 200, { method: "POST", data: controleVazia });
    await json("/urna/encerrar", 200, { method: "POST", data: controleVazia });
    await json("/urna/iniciar", 409, { method: "POST", data: controleVazia });
    const painel = await json("/aluno/minha-turma", 200, { token: consulta.token });
    const turmas = await json("/admin/apuracao", 200, { token: admin });
    const { semVotos, empate, vencedor } = turmas.find((t) => t.id === vazia.id);
    assert.deepEqual(painel.resultado, { semVotos: true, empate: false, vencedor: null });
    assert.deepEqual({ semVotos, empate, vencedor }, painel.resultado);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    db.close();
  }
});

test("apuração distingue ausência de votos, empate e vitória", async () => {
  const { apurar, textoResultado } = await import("../dist/utils/apuracao.js");
  for (const [votos, semVotos, empate, vencedor, texto] of [
    [[0], true, false, null, "Resultado: Sem votos"],
    [[0, 0], true, false, null, "Resultado: Sem votos"],
    [[1], false, false, "A", "Vencedora: A"],
    [[1, 1], false, true, null, "Resultado: EMPATE"],
    [[2, 1], false, false, "A", "Vencedora: A"],
    [[0, 2, 2], false, true, null, "Resultado: EMPATE"],
    [[0, 1], false, false, "B", "Vencedora: B"],
  ]) {
    const resultado = apurar(votos.map((n, i) => ({ nome_chapa: "ABC"[i], votos: n })));
    assert.deepEqual(resultado, { semVotos, empate, vencedor }, JSON.stringify(votos));
    assert.equal(textoResultado(resultado), texto);
  }
});
