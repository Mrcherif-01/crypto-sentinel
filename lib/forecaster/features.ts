// Turns decades of prices into a few hundred tokens the models can read,
// and computes a plain quantitative baseline to compare the AIs against.
import type { Bar, PriceHistory } from "./data/yahoo";

export interface YearRow {
  year: number;
  close: number;
  returnPct: number | null;
  high: number;
  low: number;
}

export interface PriceFeatures {
  years: YearRow[];
  lastClose: number;
  lastDate: string;
  ret: Record<"1m" | "3m" | "6m" | "1y" | "5y", number | null>;
  annualVolPct: number; // from last year of daily closes
  maxDrawdownPct: number; // whole life
  pctFromAllTimeHigh: number;
  /** Move (in %) below which the outlook counts as "stable" for this horizon. */
  stableBandPct: number;
  baseline: { direction: Direction; reason: string };
}

export type Direction = "up" | "down" | "stable";

const pct = (a: number, b: number) => (b / a - 1) * 100;
const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

/** Return over the last N months, by date (works whatever the bar spacing is). */
function retOver(bars: Bar[], months: number): number | null {
  const last = bars[bars.length - 1];
  const target = new Date(last.date);
  target.setUTCMonth(target.getUTCMonth() - months);
  const t = target.toISOString().slice(0, 10);
  if (bars[0].date > t) return null;
  let ref = bars[0];
  for (const b of bars) if (b.date <= t) ref = b;
  return round(pct(ref.close, last.close));
}

export function computeFeatures(h: PriceHistory, horizonMonths: number): PriceFeatures {
  const m = h.monthly;
  if (m.length < 2) throw new Error(`not enough price history for ${h.symbol}`);

  // One row per calendar year since listing.
  const byYear = new Map<number, Bar[]>();
  for (const b of m) {
    const y = Number(b.date.slice(0, 4));
    byYear.set(y, [...(byYear.get(y) ?? []), b]);
  }
  const years: YearRow[] = [];
  let prev: number | null = null;
  for (const [year, bars] of [...byYear.entries()].sort((a, b) => a[0] - b[0])) {
    const close = bars[bars.length - 1].close;
    years.push({
      year,
      close: round(close, 2),
      returnPct: prev ? round(pct(prev, close)) : null,
      high: round(Math.max(...bars.map((b) => b.high)), 2),
      low: round(Math.min(...bars.map((b) => b.low)), 2),
    });
    prev = close;
  }

  // Volatility from daily log returns (fallback: monthly).
  const series = h.daily.length > 30 ? h.daily.slice(-253) : m;
  const perYear = h.daily.length > 30 ? 252 : 12;
  const lr = series.slice(1).map((b, i) => Math.log(b.close / series[i].close));
  const mean = lr.reduce((a, b) => a + b, 0) / lr.length;
  const sd = Math.sqrt(lr.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, lr.length - 1));
  const annualVolPct = round(sd * Math.sqrt(perYear) * 100);

  let peak = -Infinity;
  let mdd = 0;
  for (const b of m) {
    peak = Math.max(peak, b.close);
    mdd = Math.min(mdd, pct(peak, b.close));
  }
  const recent = h.daily.length > 200 ? h.daily : m; // daily closes are more precise for the last year
  const ath = Math.max(...m.map((b) => b.close));
  const last = m[m.length - 1];

  // "Stable" = within a quarter of one standard deviation of the horizon's expected spread,
  // never tighter than 2%. Guess, tune with the backtest.
  const horizonSdPct = annualVolPct * Math.sqrt(horizonMonths / 12);
  const stableBandPct = round(Math.max(2, 0.25 * horizonSdPct));

  // Baseline: classic 12-1 month momentum (skip the latest month).
  let baseline: PriceFeatures["baseline"] = { direction: "stable", reason: "not enough history" };
  const r12 = retOver(recent, 12) ?? retOver(m, 12);
  const r1 = retOver(recent, 1);
  if (r12 != null && r1 != null) {
    const mom = ((1 + r12 / 100) / (1 + r1 / 100) - 1) * 100;
    baseline = {
      direction: Math.abs(mom) < stableBandPct * 2 ? "stable" : mom > 0 ? "up" : "down",
      reason: `12-1 month momentum ${round(mom)}%`,
    };
  }

  return {
    years,
    lastClose: round(last.close, 2),
    lastDate: h.daily.at(-1)?.date ?? last.date,
    ret: { "1m": retOver(recent, 1), "3m": retOver(recent, 3), "6m": retOver(recent, 6), "1y": retOver(recent, 12), "5y": retOver(m, 60) },
    annualVolPct,
    maxDrawdownPct: round(mdd),
    pctFromAllTimeHigh: round(pct(ath, last.close)),
    stableBandPct,
    baseline,
  };
}

/** Compact text table for the prompt: about 12 tokens per year. */
export function featuresToText(h: PriceHistory, f: PriceFeatures): string {
  const rows = f.years.map((y) => `${y.year}: close ${y.close}, ${y.returnPct == null ? "first year" : (y.returnPct >= 0 ? "+" : "") + y.returnPct + "%"}, range ${y.low}-${y.high}`);
  return [
    `${h.name} (${h.symbol}), ${h.exchange}, prices in ${h.currency}, adjusted for splits/dividends.`,
    `Listed since ${h.firstTradeDate ?? f.years[0].year}. Last close ${f.lastClose} on ${f.lastDate}.`,
    `Returns: 1m ${f.ret["1m"]}%, 3m ${f.ret["3m"]}%, 6m ${f.ret["6m"]}%, 1y ${f.ret["1y"]}%, 5y ${f.ret["5y"]}%.`,
    `Annual volatility ${f.annualVolPct}%. Worst drawdown ever ${f.maxDrawdownPct}%. Now ${f.pctFromAllTimeHigh}% from all-time high.`,
    "Year by year:",
    ...rows,
  ].join("\n");
}
