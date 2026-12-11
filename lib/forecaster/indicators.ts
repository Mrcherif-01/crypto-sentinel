// Classic trader numbers, computed by us (not by the AI), so they are always correct.
// They are shown on the card and fed to the AIs as evidence they must cite.
import type { Bar } from "./data/yahoo";

export interface Indicators {
  price: number;
  sma50: number | null;
  sma200: number | null;
  trend: "uptrend" | "downtrend" | "mixed" | "unknown"; // price vs 50d vs 200d
  cross: "golden cross" | "death cross" | null; // 50d crossed 200d in the last 60 sessions
  rsi14: number | null;
  rsiLabel: "overbought" | "oversold" | "neutral" | null;
  high52: number;
  low52: number;
  fromHigh52Pct: number;
  fromLow52Pct: number;
  volumeTrendPct: number | null; // last 20 sessions vs previous 12 months average
  drawdown1yPct: number;
  /** Plain one-line facts, each with numbers, for prompt and card. */
  facts: string[];
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;

export function sma(values: number[], n: number, end = values.length): number | null {
  if (end < n) return null;
  let s = 0;
  for (let i = end - n; i < end; i++) s += values[i];
  return s / n;
}

/** Simple moving average series, aligned with the input (null where not enough data). */
export function smaSeries(values: number[], n: number): (number | null)[] {
  return values.map((_, i) => sma(values, n, i + 1));
}

/** Wilder's RSI. */
export function rsi(values: number[], n = 14): number | null {
  if (values.length <= n) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) gain += d;
    else loss -= d;
  }
  gain /= n;
  loss /= n;
  for (let i = n + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    gain = (gain * (n - 1) + Math.max(d, 0)) / n;
    loss = (loss * (n - 1) + Math.max(-d, 0)) / n;
  }
  if (loss === 0) return 100;
  return 100 - 100 / (1 + gain / loss);
}

export function computeIndicators(daily: Bar[], currency: string): Indicators {
  const closes = daily.map((b) => b.close);
  const price = closes.at(-1)!;
  const year = daily.slice(-252);
  const high52 = Math.max(...year.map((b) => b.high || b.close));
  const low52 = Math.min(...year.map((b) => b.low || b.close));
  const sma50 = sma(closes, 50);
  const sma200 = sma(closes, 200);

  let trend: Indicators["trend"] = "unknown";
  if (sma50 != null && sma200 != null) {
    if (price > sma50 && sma50 > sma200) trend = "uptrend";
    else if (price < sma50 && sma50 < sma200) trend = "downtrend";
    else trend = "mixed";
  }

  let cross: Indicators["cross"] = null;
  if (closes.length >= 260) {
    const before50 = sma(closes, 50, closes.length - 60)!;
    const before200 = sma(closes, 200, closes.length - 60)!;
    if (before50 < before200 && sma50! > sma200!) cross = "golden cross";
    if (before50 > before200 && sma50! < sma200!) cross = "death cross";
  }

  const rsi14 = rsi(closes.slice(-120));
  const rsiLabel = rsi14 == null ? null : rsi14 >= 70 ? "overbought" : rsi14 <= 30 ? "oversold" : "neutral";

  const vols = daily.map((b) => b.volume).filter((v) => v > 0);
  let volumeTrendPct: number | null = null;
  if (vols.length > 120) {
    const recent = vols.slice(-20).reduce((a, b) => a + b, 0) / 20;
    const base = vols.slice(-272, -20).reduce((a, b) => a + b, 0) / vols.slice(-272, -20).length;
    volumeTrendPct = r1((recent / base - 1) * 100);
  }

  let peak = -Infinity;
  let dd = 0;
  for (const b of year) {
    peak = Math.max(peak, b.close);
    dd = Math.min(dd, (b.close / peak - 1) * 100);
  }

  const ind: Indicators = {
    price: r2(price),
    sma50: sma50 == null ? null : r2(sma50),
    sma200: sma200 == null ? null : r2(sma200),
    trend,
    cross,
    rsi14: rsi14 == null ? null : r1(rsi14),
    rsiLabel,
    high52: r2(high52),
    low52: r2(low52),
    fromHigh52Pct: r1((price / high52 - 1) * 100),
    fromLow52Pct: r1((price / low52 - 1) * 100),
    volumeTrendPct,
    drawdown1yPct: r1(dd),
    facts: [],
  };

  const c = currency;
  const f = ind.facts;
  f.push(`Price ${ind.price} ${c}; 52-week range ${ind.low52}-${ind.high52} ${c} (${ind.fromHigh52Pct}% from the high, +${ind.fromLow52Pct}% above the low).`);
  if (ind.sma50 != null && ind.sma200 != null)
    f.push(`50-day average ${ind.sma50}, 200-day average ${ind.sma200}: ${trend}${cross ? `, ${cross} in the last 3 months` : ""}.`);
  if (ind.rsi14 != null) f.push(`RSI(14) ${ind.rsi14} (${rsiLabel}).`);
  if (volumeTrendPct != null) f.push(`Trading volume last 20 days ${volumeTrendPct >= 0 ? "+" : ""}${volumeTrendPct}% vs the 12-month average.`);
  f.push(`Deepest fall within the last 12 months: ${ind.drawdown1yPct}%.`);
  return ind;
}
