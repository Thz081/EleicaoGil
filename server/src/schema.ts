export const schemaSql = `
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS turmas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  nome TEXT NOT NULL UNIQUE,
  periodo TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NAO_INICIADA',
  pin_hash TEXT,
  pin_failed_count INTEGER NOT NULL DEFAULT 0,
  pin_locked_until TEXT,
  last_vote_at TEXT,
  closed_result_json TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS chapas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  turma_id INTEGER NOT NULL,
  nome_chapa TEXT NOT NULL,
  representante TEXT NOT NULL,
  vice TEXT NOT NULL,
  avatar_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE CASCADE,
  UNIQUE (turma_id, nome_chapa)
);

CREATE TABLE IF NOT EXISTS votos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  turma_id INTEGER NOT NULL,
  chapa_id INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (turma_id) REFERENCES turmas(id) ON DELETE CASCADE,
  FOREIGN KEY (chapa_id) REFERENCES chapas(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS auditoria (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER,
  acao TEXT NOT NULL,
  detalhes_json TEXT,
  ip TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (admin_id) REFERENCES admins(id)
);

CREATE INDEX IF NOT EXISTS idx_chapas_turma ON chapas(turma_id);
CREATE INDEX IF NOT EXISTS idx_votos_turma ON votos(turma_id);
CREATE INDEX IF NOT EXISTS idx_votos_chapa ON votos(chapa_id);
`;
