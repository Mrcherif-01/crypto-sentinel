// Public track record, part 1: save every forecast the SERVER made, exactly as it was shown.
// Nothing here accepts input from a visitor: the only visitor input that reaches a record is the
// ticker, and it was validated before the forecast ran. There is no API that writes records.
//
// Anti-gaming rules (concept: Cherif):
// - Only real forecasts: demo forecasts and forecasts where no AI answered are never saved.
// - One open forecast per stock and horizon at a time. While a 3-month AAPL forecast is waiting
//   for its result, new AAPL 3-month forecasts are shown but not added. So nobody can pump the
//   numbers by forecasting the same stock again and again, and results never overlap.
// - Records are written once (SET NX) and never edited, except to add the outcome.
import "server-only";
import type { Direction } from "../forecaster/features";
import type { Forecast } from "../forecaster/forecast";
import { isValidSymbol } from "../forecaster/data/yahoo";
import { addMonthsPure } from "./dates";
import { durable, kv, P } from "./kv";

export interface TrackModel {
  provider: string; // "Gemini", "Groq"
  model: string; // e.g. "gemini:gemini-3.5-flash-lite"
  direction: Direction;
  confidence: number;
}

export interface Outcome {
  scoredAt: string; // ISO time the daily job scored it
  startDate: string; // price dates actually used
  endDate: string;
  startClose: number; // adjusted closes from ONE fresh price download, so splits/dividends match
  endClose: number;
  movePct: number;
  actual: Direction; // with the SAME stable band the AIs were given
}

export interface TrackRecord {
  v: 1;
  id: string;
  symbol: string;
  name: string;
  currency: string;
  madeAt: string; // ISO time the forecast was made
  asOf: string; // date of the last close the AIs saw
  price: number; // that close, as shown on the card
  horizonMonths: number;
  dueDate: string; // asOf + horizon (calendar months)
  stableBandPct: number;
  direction: Direction; // combined AI view
  confidence: number;
  consensus: Forecast["consensus"];
  models: TrackModel[];
  baselines: { momentum: Direction; alwaysUp: Direction };
  /** "auto": made by the daily job for the fixed list of 24 featured stocks; "visitor": someone pressed Forecast. */
  source?: "auto" | "visitor";
  outcome?: Outcome;
  /** Price data never arrived (delisted ticker, data provider gap). Counted and shown, not scored. */
  void?: { at: string; reason: string };
}

export interface TrackInfo {
  saved: boolean;
  id: string;
  dueDate: string;
  madeOn: string; // date of the tracked forecast (this one, or the earlier one still open)
}

export const KEYS = {
  rec: (id: string) => `${P}fc:${id}`,
  open: (symbol: string, h: number) => `${P}open:${symbol}:h${h}`,
  all: `${P}all`, // zset: id -> madeAt (ms)
  due: `${P}due`, // zset: id -> due date (ms), removed once scored or void
  scored: `${P}scored`, // zset: id -> scoredAt (ms)
  stats: `${P}stats`, // last computed public stats (JSON)
  lastScore: `${P}last:score`, // last scoring run (JSON), shown on the health check
  lastAuto: `${P}last:auto`, // last auto-forecast run (JSON)
  test: (id: string) => `${P}test:${id}`, // self-test records: separate keys, never in public stats
};

const DIRS: Direction[] = ["up", "down", "stable"];
const PROVIDERS: Record<string, string> = { gemini: "Gemini", groq: "Groq" };

export const addMonths = addMonthsPure;

/** Text from outside (company name from Yahoo): plain characters only, bounded. */
const clean = (s: unknown, max = 100) =>
  String(s ?? "")
    .replace(/[\u0000-\u001f\u007f<>"`\\]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
const dir = (x: unknown): Direction => (DIRS.includes(x as Direction) ? (x as Direction) : "stable");
const num = (x: unknown) => (Number.isFinite(Number(x)) ? Number(x) : 0);

/** Builds the stored record from a forecast object made by our own pipeline. Null when it must not be tracked. */
export function toRecord(f: Pick<Forecast, "symbol" | "name" | "currency" | "asOf" | "price" | "horizonMonths" | "stableBandPct" | "direction" | "confidence" | "consensus" | "models" | "baseline" | "demo">, now = new Date()): TrackRecord | null {
  if (f.demo || !f.models?.length) return null;
  if (!isValidSymbol(f.symbol) || !/^\d{4}-\d{2}-\d{2}$/.test(f.asOf) || !(f.price > 0)) return null;
  const symbol = f.symbol.toUpperCase();
  const h = Math.round(num(f.horizonMonths));
  if (![1, 3, 6, 12].includes(h)) return null;
  return {
    v: 1,
    id: `${symbol}-${f.asOf}-h${h}`,
    symbol,
    name: clean(f.name) || symbol,
    currency: clean(f.currency, 8),
    madeAt: now.toISOString(),
    asOf: f.asOf,
    price: num(f.price),
    horizonMonths: h,
    dueDate: addMonths(f.asOf, h),
    stableBandPct: num(f.stableBandPct),
    direction: dir(f.direction),
    confidence: num(f.confidence),
    consensus: f.consensus,
    models: f.models.slice(0, 8).map((m) => {
      const id = clean(m.model, 80);
      return { provider: PROVIDERS[id.split(":")[0]] ?? clean(id.split(":")[0], 20), model: id, direction: dir(m.direction), confidence: num(m.confidence) };
    }),
    baselines: { momentum: dir(f.baseline?.direction), alwaysUp: "up" },
  };
}

const dayMs = (d: string) => Date.parse(d + "T00:00:00Z");

/**
 * Save a freshly made forecast. Never throws: the track record must not break a forecast.
 * Returns what the card should say, or null when nothing was tracked (demo, no AI answer, store down).
 */
export async function recordForecast(f: Parameters<typeof toRecord>[0], now = new Date(), source: "auto" | "visitor" = "visitor"): Promise<TrackInfo | null> {
  const base = toRecord(f, now);
  if (!base) return null;
  const rec: TrackRecord = { ...base, source };
  // Memory is not durable on Vercel: do not tell visitors a forecast is "saved" when it is not.
  if (!durable() && process.env.TRACK_MEMORY !== "1") return null;
  const store = kv();
  try {
    // The "open" lock lives until a little after the due date, then the stock can be tracked again.
    const ttl = Math.ceil((dayMs(rec.dueDate) - now.getTime()) / 1000) + 3 * 86_400;
    const lock = JSON.stringify({ id: rec.id, dueDate: rec.dueDate, madeOn: rec.asOf });
    if (!(await store.setNX(KEYS.open(rec.symbol, rec.horizonMonths), lock, ttl))) {
      const held = JSON.parse((await store.get(KEYS.open(rec.symbol, rec.horizonMonths))) ?? "null");
      return held ? { saved: held.id === rec.id, id: String(held.id), dueDate: String(held.dueDate), madeOn: String(held.madeOn) } : null;
    }
    await store.setNX(KEYS.rec(rec.id), JSON.stringify(rec));
    await store.zadd(KEYS.all, now.getTime(), rec.id);
    await store.zadd(KEYS.due, dayMs(rec.dueDate), rec.id);
    return { saved: true, id: rec.id, dueDate: rec.dueDate, madeOn: rec.asOf };
  } catch (e) {
    console.error("track record: could not save forecast:", (e as Error)?.message);
    return null;
  }
}

export async function readRecords(ids: string[]): Promise<TrackRecord[]> {
  const out: TrackRecord[] = [];
  for (let i = 0; i < ids.length; i += 100) {
    const raw = await kv().mget(ids.slice(i, i + 100).map(KEYS.rec));
    for (const r of raw) {
      try {
        if (r) out.push(JSON.parse(r) as TrackRecord);
      } catch {}
    }
  }
  return out;
}
