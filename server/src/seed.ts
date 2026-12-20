import "dotenv/config";

import { initDb, db } from "./db.js";
import { nowIso } from "./utils/time.js";
import { hashPassword } from "./auth/password.js";
import { generatePin6, hashPin } from "./utils/pin.js";

async function main() {
  initDb();

  const adminCount = db.prepare("SELECT COUNT(*) as c FROM admins").get() as any;
  if (adminCount.c === 0) {
    const username = process.env.INITIAL_ADMIN_USERNAME;
    const password = process.env.INITIAL_ADMIN_PASSWORD;
    if (!username || !password) throw new Error("Defina INITIAL_ADMIN_USERNAME e INITIAL_ADMIN_PASSWORD para criar o administrador inicial.");
    const hash = await hashPassword(password);
    db.prepare("INSERT INTO admins (username, password_hash, created_at) VALUES (?, ?, ?)").run(username, hash, nowIso());
    console.log("Administrador inicial criado.");
  }

  const turmasCount = db.prepare("SELECT COUNT(*) as c FROM turmas").get() as any;
  if (turmasCount.c === 0) {
    for (let i = 1; i <= 12; i++) {
      const pin = generatePin6();
      const pinHash = await hashPin(pin);
      const nome = `Turma ${i.toString().padStart(2, "0")}`;
      const periodo = "2026";
      const info = db.prepare(
        "INSERT INTO turmas (nome, periodo, status, pin_hash, pin_hint, created_at) VALUES (?,?,?,?,?,?)"
      ).run(nome, periodo, "NAO_INICIADA", pinHash, null, nowIso());
      const turmaId = Number(info.lastInsertRowid);

      db.prepare(
        "INSERT INTO chapas (turma_id, nome_chapa, representante, vice, avatar_url, created_at) VALUES (?,?,?,?,?,?)"
      ).run(turmaId, "Chapa União", `Representante ${i}A`, `Vice ${i}A`, null, nowIso());
      db.prepare(
        "INSERT INTO chapas (turma_id, nome_chapa, representante, vice, avatar_url, created_at) VALUES (?,?,?,?,?,?)"
      ).run(turmaId, "Chapa Avança", `Representante ${i}B`, `Vice ${i}B`, null, nowIso());

      console.log(`${nome} -> PIN ${pin}`);
    }
  }

  console.log("Seed concluído.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
