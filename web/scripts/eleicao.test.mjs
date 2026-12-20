import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { iniciarEleicao } from "./ambiente.mjs";

const botao = (page, name) => page.getByRole("button", { name });

async function cadastrar(admin, senha) {
  await admin.goto("/admin/login");
  await admin.locator("input").first().fill("mesateste");
  await admin.locator('input[type="password"]').fill(senha);
  await botao(admin, "Entrar").click();
  await admin.getByPlaceholder("Ex.: 2º DS A").fill("Turma Azul");
  await admin.getByPlaceholder("Ex.: 2026").fill("2026");
  await admin.getByPlaceholder("Ex.: turmaA2026").fill("consulta-teste");
  await botao(admin, "Adicionar chapa").click();
  for (const [i, nome] of ["Chapa Sol", "Chapa Lua"].entries()) {
    await admin.getByPlaceholder("Ex.: Chapa União").nth(i).fill(nome);
    const nomes = admin.getByPlaceholder("Nome completo");
    await nomes.nth(2 * i).fill(`Representante ${i}`);
    await nomes.nth(2 * i + 1).fill(`Vice ${i}`);
  }
  await botao(admin, "Criar turma e gerar PIN").click();
  const aviso = await admin.getByText(/Turma criada! PIN/).innerText();
  const pin = aviso.match(/\d{6}$/)?.[0];
  assert.ok(pin, "O mesário deve receber o PIN da turma");
  return pin;
}

async function painel(urna, pin, acao) {
  await botao(urna, "Painel do mesário").click();
  const campo = urna.getByPlaceholder("000000");
  assert.equal(await campo.inputValue(), "");
  await campo.fill(pin);
  await botao(urna, acao).click();
  await campo.waitFor({ state: "hidden" });
}

async function selecionarTurma(page) {
  await page.locator("select").selectOption({ index: 1 });
  assert.match(await page.locator("option:checked").innerText(), /Turma Azul/);
}

test("cadastro, votação e consulta do resultado", async t => {
  const { pagina, senha } = await iniciarEleicao(t);
  const admin = await pagina();
  const pin = await cadastrar(admin, senha);
  const urna = await pagina();
  await urna.goto("/urna");
  await selecionarTurma(urna);
  await painel(urna, pin, "Iniciar votação");
  await botao(urna, /Chapa Sol/).click();
  await botao(urna, "Confirmar voto").click();
  await urna.getByText("Voto registrado!").waitFor();
  assert.ok(await botao(urna, /Chapa Lua/).isDisabled());

  await urna.reload();
  await selecionarTurma(urna);
  await painel(urna, pin, "Retomar votação");
  await painel(urna, pin, "Reiniciar sessão");
  await painel(urna, pin, "Retomar votação");
  await urna.getByText("Urna liberada para votação.").waitFor();

  const aluno = await pagina();
  await aluno.goto("/aluno/login");
  await selecionarTurma(aluno);
  await aluno.getByPlaceholder("Informe a senha").fill("consulta-teste");
  await botao(aluno, "Entrar").click();
  await aluno.getByText("Votos visíveis após encerramento").first().waitFor();
  assert.doesNotMatch(await aluno.locator("body").innerText(), /Vencedora|Resultado Final|\d+ votos?\b/);

  urna.once("dialog", dialog => dialog.accept());
  await painel(urna, pin, "Encerrar votação");
  await urna.getByText("Votação encerrada.").waitFor();
  await botao(aluno, "Atualizar").click();
  await aluno.getByText(/Vencedora: Chapa Sol/).waitFor();
  for (const [chapa, votos] of [["Chapa Sol", "1 voto"], ["Chapa Lua", "0 votos"]]) {
    const cartao = aluno.locator(".card").filter({ has: aluno.getByText(chapa, { exact: true }) });
    await cartao.getByText(votos, { exact: true }).waitFor();
  }

  await admin.goto("/admin/apuracao");
  for (const nome of ["Baixar PDF Geral", "PDF da Turma"]) {
    const download = admin.waitForEvent("download");
    await botao(admin, nome).click();
    const arquivo = await download;
    assert.match(arquivo.suggestedFilename(), /\.pdf$/i);
    const dados = await readFile(await arquivo.path());
    assert.equal(dados.subarray(0, 5).toString(), "%PDF-");
    assert.ok(dados.toString("latin1").trimEnd().endsWith("%%EOF"));
  }
});
