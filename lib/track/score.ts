// Public track record, part 2: the daily job. For every saved forecast whose horizon has passed,
// download the real prices, compute what actually happened with the SAME stable band the AIs were
// given, and store the outcome next to the forecast. Then recompute the public stats.
import "server-only";
import type { Direction } from "../forecaster/features";
import { parseChart } from "../forecaster/data/yahoo";
import { kv } from "./kv";
import { KEYS, readRecords, type Outcome, type TrackRecord } from "./record";
import { computeStats, type TrackStats } from "./stats";

export const label = (movePct: number, band: number): Direction => (movePct > band ? "up" : movePct < -band ? "down" : "stable");

export type Closes = { date: string; close: number }[];
/** Daily adjusted closes covering [from, to]. Injected in tests. */
export type FetchCloses = (symbol: string, from: string, to: string) => Promise<Closes | null>;

const day = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** Yahoo daily bars between two dates (adjusted for splits and dividends). Host is fixed; the symbol was validated when saved. */
export const yahooCloses: FetchCloses = async (symbol, from, to) => {
  const p1 = Math.floor(Date.parse(from + "T00:00:00Z") / 1000);
  const p2 = Math.floor(Date.parse(to + "T23:59:59Z") / 1000);
  for (const host of ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"]) {
    try {
      const res = await fetch(`${host}/v8/finance/chart/${encodeURIComponent(symbol)}?period1=${p1}&period2=${p2}&interval=1d&includeAdjustedClose=true`, {
        headers: { "user-agent": "Mozilla/5.0 (compatible; CryptoSentinel/1.0)", accept: "application/json" },
        signal: AbortSignal.timeout(6_000),
        cache: "no-store",
      });
      if (res.status === 404) return null;
      if (!res.ok) continue;
      const r = (await res.json())?.chart?.result?.[0];
      if (!r) return null;
      return parseChart(r).bars.map((b) => ({ date: b.date, close: b.close }));
    } catch {}
  }
  throw new Error("price source unavailable");
};

/**
 * Outcome of one forecast, or null if the result is not known yet.
 * Start = last close on or before the forecast's price date; end = first close on or after the due date.
 * Both come from the same download, so a split or dividend in between cannot fake a move.
 */
export function outcomeFrom(rec: TrackRecord, closes: Closes, now = new Date()): Outcome | null {
  const sorted = [...closes].filter((c) => c.close > 0).sort((a, b) => (a.date < b.date ? -1 : 1));
  const start = [...sorted].reverse().find((c) => c.date <= rec.asOf);
  const end = sorted.find((c) => c.date >= rec.dueDate);
  if (!start || !end) return null;
  const movePct = Math.round((end.close / start.close - 1) * 10_000) / 100;
  return {
    scoredAt: now.toISOString(),
    startDate: start.date,
    endDate: end.date,
    startClose: Math.round(start.close * 10_000) / 10_000,
    endClose: Math.round(end.close * 10_000) / 10_000,
    movePct,
    actual: label(movePct, rec.stableBandPct),
  };
}

export interface ScoreRun {
  checked: number;
  scored: number;
  waiting: number; // due but no closing price yet (weekend, holiday, data delay)
  voided: number;
  errors: number;
  stats: TrackStats;
}

/** Give up on a forecast whose end price still has not appeared this long after its due date. */
const VOID_AFTER_DAYS = 21;

export async function runScoring(o: { now?: Date; fetchCloses?: FetchCloses; maxItems?: number; budgetMs?: number } = {}): Promise<ScoreRun> {
  const now = o.now ?? new Date();
  const fetchCloses = o.fetchCloses ?? yahooCloses;
  const t0 = Date.now();
  const store = kv();
  // Due = due date is at least one full day in the past, so that day's close exists.
  const ids = await store.zrangeByScore(KEYS.due, 0, now.getTime() - day, o.maxItems ?? 60);
  const recs = await readRecords(ids);
  const run = { checked: 0, scored: 0, waiting: 0, voided: 0, errors: 0 };
  for (const rec of recs) {
    if (Date.now() - t0 > (o.budgetMs ?? 35_000)) break; // worst case one more record (2 x 6 s) still fits in 60 s
    run.checked++;
    if (rec.outcome || rec.void) {
      await store.zrem(KEYS.due, rec.id);
      continue;
    }
    let closes: Closes | null;
    try {
      closes = await fetchCloses(rec.symbol, iso(Date.parse(rec.asOf) - 10 * day), iso(Math.min(now.getTime(), Date.parse(rec.dueDate) + 14 * day)));
    } catch {
      run.errors++;
      continue; // try again tomorrow
    }
    const outcome = closes ? outcomeFrom(rec, closes, now) : null;
    if (outcome) {
      await store.set(KEYS.rec(rec.id), JSON.stringify({ ...rec, outcome }));
      await store.zadd(KEYS.scored, now.getTime(), rec.id);
      await store.zrem(KEYS.due, rec.id);
      run.scored++;
    } else if (now.getTime() - Date.parse(rec.dueDate) > VOID_AFTER_DAYS * day) {
      await store.set(KEYS.rec(rec.id), JSON.stringify({ ...rec, void: { at: now.toISOString(), reason: closes ? "no closing price after the due date" : "ticker no longer has price data" } }));
      await store.zadd(KEYS.scored, now.getTime(), rec.id); // listed publicly as void, never hidden
      await store.zrem(KEYS.due, rec.id);
      run.voided++;
    } else run.waiting++;
  }
  const stats = await refreshStats(now);
  await store.set(KEYS.lastScore, JSON.stringify({ at: now.toISOString(), ...run, totalScored: stats.scored, pending: stats.pending })).catch(() => {});
  return { ...run, stats };
}

/** Recompute the public numbers from every scored record and save them. */
export async function refreshStats(now = new Date()): Promise<TrackStats> {
  const store = kv();
  const ids = await store.zrevrange(KEYS.scored, 0, 49_999);
  const recs = await readRecords(ids);
  const [tracked, pending, nextDue] = await Promise.all([store.zcard(KEYS.all), store.zcard(KEYS.due), store.zminScore(KEYS.due)]);
  const stats = computeStats(recs, { tracked, pending, nextDue: nextDue == null ? null : iso(nextDue), now });
  await store.set(KEYS.stats, JSON.stringify(stats));
  return stats;
}
