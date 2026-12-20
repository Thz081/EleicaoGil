import "dotenv/config";

import { initDb, db } from "./db.js";
import { createApp } from "./app.js";
import { nowIso } from "./utils/time.js";
import { hashPassword } from "./auth/password.js";

initDb();

// garante ao menos 1 admin
const adminCount = db.prepare("SELECT COUNT(*) as c FROM admins").get() as any;
if (adminCount.c === 0) {
  const username = process.env.INITIAL_ADMIN_USERNAME;
  const password = process.env.INITIAL_ADMIN_PASSWORD;
  if (!username || !password) throw new Error("Defina INITIAL_ADMIN_USERNAME e INITIAL_ADMIN_PASSWORD para criar o administrador inicial.");
  const hash = await hashPassword(password);
  db.prepare("INSERT INTO admins (username, password_hash, created_at) VALUES (?, ?, ?)").run(username, hash, nowIso());
  console.log("Administrador inicial criado.");
}

const port = Number(process.env.PORT || 3001);
const host = process.env.HOST || "0.0.0.0";
const server = createApp().listen(port, host, () => {
  const address = server.address();
  const listeningPort = typeof address === "object" && address ? address.port : port;
  console.log(`Servidor ouvindo em ${host}:${listeningPort}`);
});
