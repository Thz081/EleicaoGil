import { db } from "../db";

const MAX_FAILS = 5;
const LOCK_MINUTES = 10;

export function checkPinLock(turmaId: number) {
  const row = db.prepare("SELECT pin_failed_count, pin_locked_until FROM turmas WHERE id=?").get(turmaId) as any;
  if (!row) return { locked: false };

  if (row.pin_locked_until) {
    const lockedUntil = new Date(row.pin_locked_until).getTime();
    if (Date.now() < lockedUntil) {
      return { locked: true, lockedUntil: row.pin_locked_until as string };
    }
  }
  return { locked: false };
}

export function registerPinFail(turmaId: number) {
  const row = db.prepare("SELECT pin_failed_count FROM turmas WHERE id=?").get(turmaId) as any;
  const next = (row?.pin_failed_count ?? 0) + 1;

  if (next >= MAX_FAILS) {
    const lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString();
    db.prepare("UPDATE turmas SET pin_failed_count=?, pin_locked_until=? WHERE id=?")
      .run(next, lockedUntil, turmaId);
    return { locked: true, lockedUntil };
  }

  db.prepare("UPDATE turmas SET pin_failed_count=? WHERE id=?").run(next, turmaId);
  return { locked: false };
}

export function resetPinFails(turmaId: number) {
  db.prepare("UPDATE turmas SET pin_failed_count=0, pin_locked_until=NULL WHERE id=?").run(turmaId);
}
