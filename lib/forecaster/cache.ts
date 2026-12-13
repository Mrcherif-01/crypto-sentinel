// Small key-value cache with an age limit.
// - Always: in-memory (per server instance), bounded in size.
// - If UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN are set: shared Redis over HTTPS,
//   so every serverless instance reuses the same forecasts and rate-limit counters.
// No file system: serverless hosts like Vercel only allow writes to /tmp, which is not shared.
import "server-only";

type Entry = { v: unknown; exp: number };
const mem = new Map<string, Entry>();
const MAX_ENTRIES = 2_000;

const redisUrl = () => (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL)?.trim().replace(/\/$/, "");
const redisToken = () => (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN)?.trim();
export const sharedStore = () => Boolean(redisUrl() && redisToken());

async function redis(cmd: (string | number)[]): Promise<unknown> {
  const res = await fetch(redisUrl()!, {
    method: "POST",
    headers: { authorization: `Bearer ${redisToken()}`, "content-type": "application/json" },
    body: JSON.stringify(cmd),
    signal: AbortSignal.timeout(3000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`cache store HTTP ${res.status}`);
  return ((await res.json()) as { result?: unknown }).result ?? null;
}

const k = (kind: string, key: string) => `ms:${kind}:${key.replace(/[^A-Za-z0-9._^=+-]/g, "_").slice(0, 120)}`;

function memSet(key: string, v: unknown, ttlS: number) {
  if (mem.size >= MAX_ENTRIES) mem.delete(mem.keys().next().value!);
  mem.set(key, { v, exp: Date.now() + ttlS * 1000 });
}

export async function readCache<T>(kind: string, key: string): Promise<T | null> {
  const id = k(kind, key);
  const e = mem.get(id);
  if (e && e.exp > Date.now()) return e.v as T;
  if (e) mem.delete(id);
  if (!sharedStore()) return null;
  try {
    const raw = await redis(["GET", id]);
    return typeof raw === "string" ? (JSON.parse(raw) as T) : null;
  } catch {
    return null; // the cache must never break a request
  }
}

export async function writeCache(kind: string, key: string, value: unknown, ttlS: number): Promise<void> {
  if (value == null) return;
  const id = k(kind, key);
  memSet(id, value, ttlS);
  if (!sharedStore()) return;
  try {
    await redis(["SET", id, JSON.stringify(value), "EX", Math.max(1, Math.round(ttlS))]);
  } catch {}
}

/** Read-through cache. Concurrent callers for the same key share one computation. */
const inflight = new Map<string, Promise<unknown>>();
export async function cached<T>(kind: string, key: string, ttlS: number, make: () => Promise<T>): Promise<T> {
  const hit = await readCache<T>(kind, key);
  if (hit != null) return hit;
  const id = k(kind, key);
  const running = inflight.get(id);
  if (running) return running as Promise<T>;
  const p = (async () => {
    try {
      const v = await make();
      await writeCache(kind, key, v, ttlS);
      return v;
    } finally {
      inflight.delete(id);
    }
  })();
  inflight.set(id, p);
  return p;
}

/** Counter for rate limits: returns the count after incrementing, inside a window of ttlS seconds. */
export async function incr(kind: string, key: string, ttlS: number): Promise<number> {
  const id = k(kind, key);
  if (sharedStore()) {
    try {
      const n = Number(await redis(["INCR", id]));
      if (n === 1) await redis(["EXPIRE", id, ttlS]);
      return n;
    } catch {}
  }
  const e = mem.get(id);
  const n = e && e.exp > Date.now() ? Number(e.v) + 1 : 1;
  if (n === 1) memSet(id, 1, ttlS);
  else e!.v = n;
  return n;
}

/** For tests. */
export function clearMemoryCache() {
  mem.clear();
  inflight.clear();
}

export const HOUR = 3600;
export const DAY = 24 * HOUR;
