// DEMO_MODE=1: simulated quotes, search and charts, so the site can be previewed with no
// internet access to Yahoo and no API keys. Every page shows a "demo data" banner in this mode.
import "server-only";
import type { Quote, SearchHit } from "./forecaster/data/yahoo";
import { DEFAULT_STOCKS } from "./stocks";

export const isDemoMode = () => process.env.DEMO_MODE === "1";
export const isDemoSymbol = (s: string) => /^DEMO-[A-C]$/.test(s);

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
}
const seedOf = (s: string) => [...s].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 100_000;

export function demoSeries(symbol: string, n = 260): { date: string; close: number }[] {
  const r = rng(seedOf(symbol));
  let p = 20 + r() * 400;
  const drift = (r() - 0.45) * 0.004;
  const out: { date: string; close: number }[] = [];
  const start = Date.now() - n * 1.45 * 864e5;
  for (let i = 0; i < n; i++) {
    p *= 1 + drift + (r() - 0.5) * 0.035;
    out.push({ date: new Date(start + i * 1.45 * 864e5).toISOString().slice(0, 10), close: Math.round(p * 100) / 100 });
  }
  return out;
}

export function demoQuote(symbol: string): Quote {
  const s = demoSeries(symbol);
  const price = s.at(-1)!.close;
  const prev = s.at(-2)!.close;
  const known = DEFAULT_STOCKS.find((d) => d.symbol === symbol);
  return {
    symbol,
    name: known?.name ?? symbol,
    currency: symbol.endsWith(".PA") || symbol.endsWith(".DE") || symbol.endsWith(".AS") ? "EUR" : "USD",
    exchange: "Demo data",
    price,
    changePct: Math.round((price / prev - 1) * 10_000) / 100,
    spark: s.slice(-22).map((p) => p.close),
    marketTime: new Date().toISOString(),
    marketState: "closed",
  };
}

export function demoSearch(q: string): SearchHit[] {
  const t = q.toLowerCase();
  const hits = DEFAULT_STOCKS.filter((d) => d.symbol.toLowerCase().includes(t) || d.name.toLowerCase().includes(t)).map((d) => ({
    symbol: d.symbol,
    name: d.name,
    exchange: "Demo data",
    type: "EQUITY",
  }));
  return [...hits, { symbol: "DEMO-A", name: "Demo Motors (fake company)", exchange: "Demo Exchange", type: "EQUITY" }].slice(0, 10);
}

const DEMO_CRYPTO: Record<string, number> = { BTCUSDT: 90000, ETHUSDT: 3100, SOLUSDT: 140, BNBUSDT: 600, XRPUSDT: 2.1, ADAUSDT: 0.42 };

/** DEMO_MODE only: 36 simulated hourly candles for a crypto pair. */
export function demoCandles(symbol: string) {
  const r = rng(seedOf(symbol) + 11);
  let p = DEMO_CRYPTO[symbol] ?? 100;
  const now = Date.now() - (Date.now() % 36e5);
  return Array.from({ length: 36 }, (_, i) => {
    const open = p;
    p *= 1 + (r() - 0.48) * 0.012;
    return { time: now - (35 - i) * 36e5, open, high: Math.max(open, p) * 1.002, low: Math.min(open, p) * 0.998, close: p, volume: 1000 * r() };
  });
}

/** DEMO_MODE only: a simulated 24h ticker for the tracked crypto pairs. */
export function demoCryptoTicker() {
  return Object.keys(DEMO_CRYPTO).map((symbol) => {
    const c = demoCandles(symbol);
    const price = c.at(-1)!.close;
    const first = c[12].open;
    return {
      symbol, price, change24h: Math.round((price / first - 1) * 10_000) / 100,
      high24h: Math.max(...c.slice(12).map((x) => x.high)), low24h: Math.min(...c.slice(12).map((x) => x.low)),
      volume: 12345, quoteVolume: price * 120000, trades: 50000,
    };
  });
}
