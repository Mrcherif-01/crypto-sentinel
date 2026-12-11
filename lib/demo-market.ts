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
