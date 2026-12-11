// Durable storage for the public track record.
// Uses the same Upstash Redis (REST API) as the forecast cache, but with NO expiry on the records:
// every forecast must survive until it is scored, months later.
// Without Upstash it falls back to memory, which is fine for local tests but is NOT durable
// (lost on every restart and not shared between Vercel instances). The page says so.
import "server-only";

// Vercel's Upstash integration may name them KV_REST_API_URL / KV_REST_API_TOKEN: both work.
const url = () => (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL)?.trim().replace(/\/$/, "");
const token = () => (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN)?.trim();
export const durable = () => Boolean(url() && token());

export const P = "ms:track:"; // every key of the track record starts with this

export interface KV {
  get(key: string): Promise<string | null>;
  mget(keys: string[]): Promise<(string | null)[]>;
  set(key: string, value: string): Promise<void>;
  /** Set only if the key does not exist. Returns true when it was set. Optional expiry in seconds. */
  setNX(key: string, value: string, ttlS?: number): Promise<boolean>;
  zadd(key: string, score: number, member: string): Promise<void>;
  zrem(key: string, member: string): Promise<void>;
  zcard(key: string): Promise<number>;
  /** Members with min <= score <= max, lowest score first. */
  zrangeByScore(key: string, min: number, max: number, limit: number): Promise<string[]>;
  /** Members by rank, highest score first. */
  zrevrange(key: string, start: number, stop: number): Promise<string[]>;
  /** Lowest score in the set, or null when empty. */
  zminScore(key: string): Promise<number | null>;
}

// ---------------------------------------------------------------- Upstash (REST)

async function cmd(args: (string | number)[]): Promise<unknown> {
  const res = await fetch(url()!, {
    method: "POST",
    headers: { authorization: `Bearer ${token()}`, "content-type": "application/json" },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(6000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`track store HTTP ${res.status}`);
  const j = (await res.json()) as { result?: unknown; error?: string };
  if (j.error) throw new Error(`track store: ${j.error}`);
  return j.result ?? null;
}

const upstash: KV = {
  async get(k) {
    const r = await cmd(["GET", k]);
    return typeof r === "string" ? r : null;
  },
  async mget(keys) {
    if (!keys.length) return [];
    const r = (await cmd(["MGET", ...keys])) as unknown[];
    return (r ?? []).map((x) => (typeof x === "string" ? x : null));
  },
  async set(k, v) {
    await cmd(["SET", k, v]);
  },
  async setNX(k, v, ttlS) {
    const r = await cmd(ttlS ? ["SET", k, v, "NX", "EX", Math.max(1, Math.round(ttlS))] : ["SET", k, v, "NX"]);
    return r === "OK";
  },
  async zadd(k, score, m) {
    await cmd(["ZADD", k, score, m]);
  },
  async zrem(k, m) {
    await cmd(["ZREM", k, m]);
  },
  async zcard(k) {
    return Number(await cmd(["ZCARD", k])) || 0;
  },
  async zrangeByScore(k, min, max, limit) {
    return ((await cmd(["ZRANGE", k, min, max, "BYSCORE", "LIMIT", 0, limit])) as string[]) ?? [];
  },
  async zrevrange(k, start, stop) {
    return ((await cmd(["ZRANGE", k, start, stop, "REV"])) as string[]) ?? [];
  },
  async zminScore(k) {
    const r = (await cmd(["ZRANGE", k, 0, 0, "WITHSCORES"])) as string[];
    return r?.length >= 2 ? Number(r[1]) : null;
  },
};

// ---------------------------------------------------------------- memory (tests, local preview)

const strings = new Map<string, { v: string; exp: number }>();
const zsets = new Map<string, Map<string, number>>();
const live = (k: string) => {
  const e = strings.get(k);
  if (e && e.exp && e.exp < Date.now()) strings.delete(k);
  return strings.get(k)?.v ?? null;
};
const zset = (k: string) => zsets.get(k) ?? zsets.set(k, new Map()).get(k)!;
const sorted = (k: string) => [...zset(k).entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));

export const memoryKV: KV = {
  async get(k) {
    return live(k);
  },
  async mget(keys) {
    return keys.map(live);
  },
  async set(k, v) {
    strings.set(k, { v, exp: 0 });
  },
  async setNX(k, v, ttlS) {
    if (live(k) != null) return false;
    strings.set(k, { v, exp: ttlS ? Date.now() + ttlS * 1000 : 0 });
    return true;
  },
  async zadd(k, s, m) {
    zset(k).set(m, s);
  },
  async zrem(k, m) {
    zset(k).delete(m);
  },
  async zcard(k) {
    return zset(k).size;
  },
  async zrangeByScore(k, min, max, limit) {
    return sorted(k).filter(([, s]) => s >= min && s <= max).slice(0, limit).map(([m]) => m);
  },
  async zrevrange(k, start, stop) {
    return sorted(k).reverse().slice(start, stop + 1).map(([m]) => m);
  },
  async zminScore(k) {
    return sorted(k)[0]?.[1] ?? null;
  },
};

export function clearMemoryKV() {
  strings.clear();
  zsets.clear();
}

export const kv = (): KV => (durable() ? upstash : memoryKV);
