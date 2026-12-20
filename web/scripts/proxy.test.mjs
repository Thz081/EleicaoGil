import assert from "node:assert/strict";
import test from "node:test";
import { resolveConfig } from "vite";

test("o proxy remove apenas o prefixo da API e preserva uploads", async () => {
  const { server } = await resolveConfig({}, "serve");
  function destino(path) {
    for (const [prefix, options] of Object.entries(server.proxy)) {
      const matches = prefix.startsWith("^") ? new RegExp(prefix).test(path) : path.startsWith(prefix);
      if (matches) return options.rewrite?.(path) ?? path;
    }
    return null;
  }

  assert.equal(destino("/api/health"), "/health");
  assert.equal(destino("/api/public/turmas?q=/api/teste"), "/public/turmas?q=/api/teste");
  assert.equal(destino("/uploads/logo.png"), "/uploads/logo.png");
  assert.equal(destino("/aplicativo"), null);
  assert.equal(destino("/apiario"), null);
});
