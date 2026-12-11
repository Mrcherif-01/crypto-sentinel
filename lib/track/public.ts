// What the public page and API read. Live counts (tracked, pending) are read fresh; the hit-rate
// numbers come from the last daily scoring run, or are computed on the spot if none ran yet.
import "server-only";
import { isDemoMode } from "../demo-market";
import { demoStats } from "./demo";
import { durable, kv } from "./kv";
import { KEYS } from "./record";
import { refreshStats } from "./score";
import type { TrackStats } from "./stats";

export type PublicStats = TrackStats & { storage: "durable" | "memory" | "demo" };

let memo: { at: number; v: PublicStats } | null = null;

export async function publicStats(): Promise<PublicStats> {
  if (isDemoMode()) return { ...demoStats(), storage: "demo" };
  if (memo && Date.now() - memo.at < 60_000) return memo.v;
  const store = kv();
  const raw = await store.get(KEYS.stats);
  let s: TrackStats;
  try {
    s = raw ? (JSON.parse(raw) as TrackStats) : await refreshStats();
  } catch {
    s = await refreshStats();
  }
  const [tracked, pending, nextDue] = await Promise.all([store.zcard(KEYS.all), store.zcard(KEYS.due), store.zminScore(KEYS.due)]);
  const v: PublicStats = { ...s, tracked, pending, nextDue: nextDue == null ? null : new Date(nextDue).toISOString().slice(0, 10), storage: durable() ? "durable" : "memory" };
  memo = { at: Date.now(), v };
  return v;
}

export function clearStatsMemo() {
  memo = null;
}
