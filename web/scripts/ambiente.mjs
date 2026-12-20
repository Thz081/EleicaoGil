import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

export async function iniciarEleicao(t) {
  const uploads = await mkdtemp(join(tmpdir(), "eleicao-e2e-"));
  const senha = randomBytes(16).toString("hex");
  let api, vite, navegador, banco;
  t.after(async () => {
    await navegador?.close();
    await vite?.close();
    if (api?.listening) await new Promise(resolve => api.close(resolve));
    banco?.close();
    await rm(uploads, { recursive: true, force: true });
  });

  // A API lê a configuração ao importar os módulos.
  Object.assign(process.env, {
    DOTENV_CONFIG_PATH: join(uploads, ".env"),
    DATABASE_PATH: ":memory:",
    UPLOADS_PATH: uploads,
    JWT_SECRET: randomBytes(32).toString("hex"),
    VOTE_COOLDOWN_SECONDS: "3",
    VITE_API_URL: "/api"
  });
  const { createApp } = await import("../../server/dist/app.js");
  const { db, initDb } = await import("../../server/dist/db.js");
  const { hashPassword } = await import("../../server/dist/auth/password.js");
  banco = db;
  initDb();
  db.prepare("INSERT INTO admins (username, password_hash, created_at) VALUES (?, ?, ?)")
    .run("mesateste", await hashPassword(senha), new Date().toISOString());

  api = createApp().listen(0, "127.0.0.1");
  await once(api, "listening");
  const target = `http://127.0.0.1:${api.address().port}`;
  // Preserva a reescrita de caminhos do vite.config.ts, alterando apenas o destino.
  vite = await createServer({
    mode: "test",
    envDir: false,
    server: {
      host: "127.0.0.1", port: 0, hmr: false,
      proxy: { "^/api/": { target }, "/uploads": { target } }
    }
  });
  await vite.listen();
  const baseURL = `http://127.0.0.1:${vite.httpServer.address().port}`;
  navegador = await chromium.launch();
  async function pagina() {
    const page = await navegador.newPage({ baseURL });
    page.setDefaultTimeout(12000);
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.origin === baseURL ? route.continue() : route.abort();
    });
    return page;
  }
  return { pagina, senha };
}
