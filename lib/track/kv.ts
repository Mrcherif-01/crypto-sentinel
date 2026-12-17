// Durable track-record storage backed by Supabase PostgreSQL.
// The track record is server-owned: all access uses the Supabase service-role key and never reaches the browser.
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = () => process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
export const durable = () => Boolean(supabaseUrl() && serviceKey());

let admin: SupabaseClient | null = null;
function db(): SupabaseClient {
  if (!supabaseUrl() || !serviceKey()) throw new Error("Track storage requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  if (!admin) admin = createClient(supabaseUrl()!, serviceKey()!, { auth: { autoRefreshToken: false, persistSession: false } });
  return admin;
}

export const P = "ms:track:";
export interface KV {
  get(key: string): Promise<string | null>;
  mget(keys: string[]): Promise<(string | null)[]>;
  set(key: string, value: string): Promise<void>;
  setNX(key: string, value: string, ttlS?: number): Promise<boolean>;
  zadd(key: string, score: number, member: string): Promise<void>;
  zrem(key: string, member: string): Promise<void>;
  zcard(key: string): Promise<number>;
  zrangeByScore(key: string, min: number, max: number, limit: number): Promise<string[]>;
  zrevrange(key: string, start: number, stop: number): Promise<string[]>;
  zminScore(key: string): Promise<number | null>;
}

const supabaseKV: KV = {
  async get(key) {
    const { data, error } = await db().from("track_kv").select("value,expires_at").eq("key", key).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    if (data.expires_at && Date.parse(data.expires_at) <= Date.now()) {
      await db().from("track_kv").delete().eq("key", key);
      return null;
    }
    return data.value;
  },
  async mget(keys) {
    if (!keys.length) return [];
    const { data, error } = await db().from("track_kv").select("key,value,expires_at").in("key", keys);
    if (error) throw error;
    const values = new Map((data ?? []).map((row) => [row.key, row.expires_at && Date.parse(row.expires_at) <= Date.now() ? null : row.value]));
    return keys.map((key) => values.get(key) ?? null);
  },
  async set(key, value) {
    const { error } = await db().from("track_kv").upsert({ key, value, expires_at: null }, { onConflict: "key" });
    if (error) throw error;
  },
  async setNX(key, value, ttlS) {
    const { data, error } = await db().rpc("track_kv_set_nx", {
      p_key: key,
      p_value: value,
      p_ttl_seconds: ttlS == null ? null : Math.max(1, Math.round(ttlS)),
    });
    if (error) throw error;
    return data === true;
  },
  async zadd(key, score, member) {
    const { error } = await db().from("track_zset").upsert({ set_key: key, member, score }, { onConflict: "set_key,member" });
    if (error) throw error;
  },
  async zrem(key, member) {
    const { error } = await db().from("track_zset").delete().eq("set_key", key).eq("member", member);
    if (error) throw error;
  },
  async zcard(key) {
    const { count, error } = await db().from("track_zset").select("member", { count: "exact", head: true }).eq("set_key", key);
    if (error) throw error;
    return count ?? 0;
  },
  async zrangeByScore(key, min, max, limit) {
    const { data, error } = await db().from("track_zset").select("member").eq("set_key", key).gte("score", min).lte("score", max).order("score", { ascending: true }).limit(limit);
    if (error) throw error;
    return (data ?? []).map((row) => row.member);
  },
  async zrevrange(key, start, stop) {
    const { data, error } = await db().from("track_zset").select("member").eq("set_key", key).order("score", { ascending: false }).range(start, stop);
    if (error) throw error;
    return (data ?? []).map((row) => row.member);
  },
  async zminScore(key) {
    const { data, error } = await db().from("track_zset").select("score").eq("set_key", key).order("score", { ascending: true }).limit(1).maybeSingle();
    if (error) throw error;
    return data?.score ?? null;
  },
};

// In-memory adapter remains available for unit tests and local development only.
const strings = new Map<string, { v: string; exp: number }>();
const zsets = new Map<string, Map<string, number>>();
const live = (key: string) => {
  const entry = strings.get(key);
  if (entry?.exp && entry.exp <= Date.now()) strings.delete(key);
  return strings.get(key)?.v ?? null;
};
const zset = (key: string) => zsets.get(key) ?? zsets.set(key, new Map()).get(key)!;
const sorted = (key: string) => [...zset(key).entries()].sort((a,b)=>a[1]-b[1] || (a[0]<b[0]?-1:1));
export const memoryKV: KV = {
  async get(key) { return live(key); },
  async mget(keys) { return keys.map(live); },
  async set(key,value) { strings.set(key,{v:value,exp:0}); },
  async setNX(key,value,ttlS) {
    if (live(key)!=null) return false;
    strings.set(key,{v:value,exp:ttlS?Date.now()+ttlS*1000:0});
    return true;
  },
  async zadd(key,score,member) { zset(key).set(member,score); },
  async zrem(key,member) { zset(key).delete(member); },
  async zcard(key) { return zset(key).size; },
  async zrangeByScore(key,min,max,limit) { return sorted(key).filter(([,score])=>score>=min&&score<=max).slice(0,limit).map(([member])=>member); },
  async zrevrange(key,start,stop) { return sorted(key).reverse().slice(start,stop+1).map(([member])=>member); },
  async zminScore(key) { return sorted(key)[0]?.[1]??null; },
};
export function clearMemoryKV() { strings.clear(); zsets.clear(); }
export const kv = (): KV => (durable() ? supabaseKV : memoryKV);
