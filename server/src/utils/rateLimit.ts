type Entry = { count: number; resetAt: number };

const store = new Map<string, Entry>();

export function checkRateLimit(key: string, max: number, windowSeconds: number) {
  const now = Date.now();
  const e = store.get(key);
  if (!e || e.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { ok: true, remaining: max - 1, resetAt: now + windowSeconds * 1000 };
  }
  if (e.count >= max) {
    return { ok: false, remaining: 0, resetAt: e.resetAt };
  }
  e.count += 1;
  store.set(key, e);
  return { ok: true, remaining: max - e.count, resetAt: e.resetAt };
}
