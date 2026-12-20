import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

export type Db = Database.Database;

const dbPath = process.env.DATABASE_PATH || "./data.sqlite";

function ensureDir(filePath: string) {
  const dir = path.dirname(filePath);
  if (dir && dir !== "." && !fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

export const db: Db = (() => {
  ensureDir(dbPath);
  const d = new Database(dbPath);
  d.pragma("journal_mode = WAL");
  return d;
})();

export function initDb() {
  db.exec(`
  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS turmas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    periodo TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'NAO_INICIADA',
    pin_hash TEXT NOT NULL,
    pin_hint TEXT,
    senha_aluno_hash TEXT,
    last_vote_at INTEGER,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS chapas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    turma_id INTEGER NOT NULL,
    nome_chapa TEXT NOT NULL,
    representante TEXT NOT NULL,
    vice TEXT NOT NULL,
    avatar_url TEXT,
    created_at TEXT NOT NULL,
    UNIQUE(turma_id, nome_chapa),
    FOREIGN KEY(turma_id) REFERENCES turmas(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS votos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    turma_id INTEGER NOT NULL,
    chapa_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(turma_id) REFERENCES turmas(id) ON DELETE CASCADE,
    FOREIGN KEY(chapa_id) REFERENCES chapas(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS auditoria (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    admin_id INTEGER,
    acao TEXT NOT NULL,
    detalhes TEXT,
    created_at TEXT NOT NULL,
    ip TEXT,
    user_agent TEXT,
    FOREIGN KEY(admin_id) REFERENCES admins(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_votos_turma ON votos(turma_id);
  CREATE INDEX IF NOT EXISTS idx_votos_chapa ON votos(chapa_id);
  `);

  // migration: adiciona coluna se ainda não existir (banco já criado antes)
  const cols = db.prepare("PRAGMA table_info(turmas)").all() as any[];
  const hasCol = cols.some((c) => c.name === "senha_aluno_hash");
  if (!hasCol) {
    db.exec("ALTER TABLE turmas ADD COLUMN senha_aluno_hash TEXT");
    console.log("[migration] coluna senha_aluno_hash adicionada.");
  }
}
