import "server-only";
import { cached, HOUR } from "../cache";
// Prices from Yahoo Finance's public chart endpoint (the same one yfinance uses).
// Free, no key, worldwide (use exchange suffixes: MC.PA Paris, 7203.T Tokyo, VOD.L London,
// SAP.DE Xetra, RELIANCE.NS India, 0700.HK Hong Kong, PETR4.SA Brazil, SHOP.TO Toronto).
// It is UNOFFICIAL: no SLA, can rate-limit or change shape. For production, cache results
// in a database and keep a paid or official fallback (see PLAN.md).

export interface Bar {
  date: string; // YYYY-MM-DD
  close: number; // split/dividend adjusted when Yahoo provides it
  high: number;
  low: number;
  volume: number;
}

export interface PriceHistory {
  symbol: string;
  name: string;
  currency: string;
  exchange: string;
  firstTradeDate: string | null;
  monthly: Bar[]; // whole life of the listing
  daily: Bar[]; // last ~2 years (enough for a 200-day average)
}

const UA = { "user-agent": "Mozilla/5.0 (compatible; CryptoSentinel/1.0)", accept: "application/json" };
const HOSTS = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"];

/** GET JSON from Yahoo, trying the second host when the first fails. Host is fixed: no user input reaches it. */
async function yahooJson(pathAndQuery: string, timeoutMs = 10_000): Promise<any> {
  let last: unknown;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + pathAndQuery, { headers: UA, signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
      if (res.status === 404) return (await res.json().catch(() => null)) ?? { notFound: true };
      if (!res.ok) throw new Error(`Yahoo HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      last = e;
    }
  }
  throw last ?? new Error("Yahoo unavailable");
}

async function chart(symbol: string, range: string, interval: string): Promise<any> {
  // range=max silently downgrades monthly bars to quarterly, so the full history asks by dates.
  const span = range === "max" ? `period1=0&period2=${Math.floor(Date.now() / 1000)}` : `range=${range}`;
  const data = await yahooJson(`/v8/finance/chart/${encodeURIComponent(symbol)}?${span}&interval=${interval}&includeAdjustedClose=true`, 12_000);
  const r = data?.chart?.result?.[0];
  if (!r) throw new NotFoundError(`No price data for ${symbol}`);
  return r;
}

export class NotFoundError extends Error {}

export function parseChart(r: any): { meta: any; bars: Bar[] } {
  const ts: number[] = r.timestamp ?? [];
  const q = r.indicators?.quote?.[0] ?? {};
  const adj: (number | null)[] | undefined = r.indicators?.adjclose?.[0]?.adjclose;
  const bars: Bar[] = [];
  ts.forEach((t, i) => {
    const close = adj?.[i] ?? q.close?.[i];
    if (close == null || !Number.isFinite(close)) return;
    // Scale high/low by the same adjustment factor as the close.
    const raw = q.close?.[i] ?? close;
    const f = raw ? close / raw : 1;
    bars.push({
      date: new Date(t * 1000).toISOString().slice(0, 10),
      close,
      high: (q.high?.[i] ?? raw) * f,
      low: (q.low?.[i] ?? raw) * f,
      volume: q.volume?.[i] ?? 0,
    });
  });
  return { meta: r.meta ?? {}, bars };
}

/** Whole history (monthly) + last 2 years (daily). Cached 6 hours. */
export async function fetchPriceHistory(symbol: string): Promise<PriceHistory> {
  return cached("prices", symbol, 6 * HOUR, () => fetchFresh(symbol));
}

async function fetchFresh(symbol: string): Promise<PriceHistory> {
  const [m, d] = await Promise.all([chart(symbol, "max", "1mo"), chart(symbol, "2y", "1d")]);
  const monthly = parseChart(m);
  const daily = parseChart(d);
  const meta = { ...monthly.meta, ...daily.meta };
  if (monthly.bars.length < 2 && daily.bars.length < 2) throw new NotFoundError(`Not enough price history for ${symbol}`);
  return {
    symbol,
    name: cleanName(meta.longName ?? meta.shortName ?? symbol),
    currency: meta.currency ?? "?",
    exchange: meta.fullExchangeName ?? meta.exchangeName ?? "?",
    firstTradeDate: meta.firstTradeDate ? new Date(meta.firstTradeDate * 1000).toISOString().slice(0, 10) : null,
    monthly: monthly.bars.length >= 2 ? monthly.bars : daily.bars,
    daily: daily.bars,
  };
}

const cleanName = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, 120);

// ---------------------------------------------------------------- quotes, search

export interface Quote {
  symbol: string;
  name: string;
  currency: string;
  exchange: string;
  price: number;
  changePct: number | null; // vs previous session close
  spark: number[]; // last month of daily closes
  marketTime: string | null;
  marketState: "open" | "closed";
}

export function parseQuote(symbol: string, r: any): Quote | null {
  const { meta, bars } = parseChart(r);
  const closes = bars.map((b) => b.close);
  const price = Number(meta.regularMarketPrice ?? closes.at(-1));
  if (!Number.isFinite(price) || price <= 0) return null;
  const t = Number(meta.regularMarketTime);
  const marketDay = Number.isFinite(t) && t > 0 ? new Date(t * 1000).toISOString().slice(0, 10) : null;
  // If the last bar is today's session, compare with the bar before it; otherwise with the last bar.
  const lastBarDay = bars.at(-1)?.date ?? null;
  const prev = marketDay && lastBarDay === marketDay ? closes.at(-2) : closes.at(-1);
  const changePct = prev && prev > 0 ? Math.round((price / prev - 1) * 10_000) / 100 : null;
  const period = meta.currentTradingPeriod?.regular;
  const now = Date.now() / 1000;
  return {
    symbol,
    name: cleanName(meta.longName ?? meta.shortName ?? symbol),
    currency: String(meta.currency ?? ""),
    exchange: cleanName(meta.fullExchangeName ?? meta.exchangeName ?? ""),
    price,
    changePct,
    spark: closes.slice(-22).map((c) => Math.round(c * 1000) / 1000),
    marketTime: Number.isFinite(t) && t > 0 ? new Date(t * 1000).toISOString() : null,
    marketState: period && now >= period.start && now <= period.end ? "open" : "closed",
  };
}

/** Latest price + 1-month sparkline for one symbol. Cached 60 s. */
export async function fetchQuote(symbol: string): Promise<Quote | null> {
  return cached("quote", symbol, 60, async () => {
    try {
      return parseQuote(symbol, await chart(symbol, "1mo", "1d"));
    } catch (e) {
      if (e instanceof NotFoundError) return null;
      throw e;
    }
  });
}

export interface SearchHit {
  symbol: string;
  name: string;
  exchange: string;
  type: string; // EQUITY, ETF, INDEX, CRYPTOCURRENCY...
}

const TYPES = new Set(["EQUITY", "ETF", "INDEX", "MUTUALFUND", "CRYPTOCURRENCY"]);

export function parseSearch(data: any): SearchHit[] {
  const quotes: any[] = Array.isArray(data?.quotes) ? data.quotes : [];
  return quotes
    .filter((q) => typeof q?.symbol === "string" && TYPES.has(String(q.quoteType)) && isValidSymbol(q.symbol))
    .map((q) => ({
      symbol: String(q.symbol).toUpperCase(),
      name: cleanName(q.longname ?? q.shortname ?? q.symbol),
      exchange: cleanName(q.exchDisp ?? q.exchange ?? ""),
      type: String(q.quoteType),
    }))
    .slice(0, 10);
}

/** Search every listed stock worldwide by name or ticker. Cached 1 hour per query. */
export async function searchSymbols(query: string): Promise<SearchHit[]> {
  const q = query.trim().slice(0, 40);
  if (!q) return [];
  return cached("search", q.toLowerCase(), HOUR, async () =>
    parseSearch(await yahooJson(`/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0&listsCount=0&enableFuzzyQuery=true`, 8_000)),
  );
}

/** Tickers look like AAPL, MC.PA, 7203.T, BRK-B, ^GSPC, BTC-USD, EURUSD=X. Anything else is refused. */
export function isValidSymbol(s: unknown): s is string {
  return typeof s === "string" && /^[A-Z0-9^][A-Z0-9.\-=^]{0,19}$/i.test(s) && !s.includes("..");
}

export const RANGES = { "1mo": "1d", "6mo": "1d", "1y": "1d", "5y": "1wk", max: "1mo" } as const;
export type Range = keyof typeof RANGES;

/** Close prices for the stock page chart. Cached 30 minutes. */
export async function fetchSeries(symbol: string, range: Range): Promise<{ quote: Quote | null; points: { date: string; close: number }[] } | null> {
  return cached("series", `${symbol}-${range}`, 30 * 60, async () => {
    try {
      const span = range === "max" ? "max" : range;
      const r = await chart(symbol, span, RANGES[range]);
      const { bars } = parseChart(r);
      return { quote: parseQuote(symbol, r), points: bars.map((b) => ({ date: b.date, close: Math.round(b.close * 1000) / 1000 })) };
    } catch (e) {
      if (e instanceof NotFoundError) return null;
      throw e;
    }
  });
}
