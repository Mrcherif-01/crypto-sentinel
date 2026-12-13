// Honest check, part 1: how often would simple rules have called this stock's direction
// right over its own history? This is cheap, has no look-ahead, and gives the AIs a bar to beat.
// (Backtesting the AIs themselves is not honest: they were trained on that history.)
// Part 2 is the forward journal in journal.ts.
import type { Bar } from "./data/yahoo";
import type { Direction } from "./features";

export interface RuleScore {
  rule: string;
  hitRatePct: number;
  calls: number;
}

export interface Backtest {
  horizonMonths: number;
  stableBandPct: number;
  periods: number;
  from: string;
  to: string;
  actualMix: Record<Direction, number>; // % of periods that ended up / down / stable
  rules: RuleScore[];
}

const label = (movePct: number, band: number): Direction => (movePct > band ? "up" : movePct < -band ? "down" : "stable");

/** Keep one bar per calendar month (handles quarterly or uneven data). */
function monthEnds(bars: Bar[]): Bar[] {
  const out = new Map<string, Bar>();
  for (const b of bars) out.set(b.date.slice(0, 7), b);
  return [...out.values()];
}

export function backtestRules(monthly: Bar[], horizonMonths: number, stableBandPct: number): Backtest | null {
  const m = monthEnds(monthly);
  const start = 13;
  if (m.length < start + horizonMonths + 12) return null;
  const c = m.map((b) => b.close);
  const rules: Record<string, (t: number) => Direction> = {
    "Momentum (last 12 months, skipping the latest)": (t) => label((c[t - 1] / c[t - 12] - 1) * 100, stableBandPct * 2),
    "Trend (price above its 10-month average)": (t) => {
      const avg = c.slice(t - 9, t + 1).reduce((a, b) => a + b, 0) / 10;
      return c[t] > avg * 1.01 ? "up" : c[t] < avg * 0.99 ? "down" : "stable";
    },
    "Always up": () => "up",
  };
  const hits: Record<string, number> = Object.fromEntries(Object.keys(rules).map((k) => [k, 0]));
  const mix: Record<Direction, number> = { up: 0, down: 0, stable: 0 };
  let n = 0;
  for (let t = start; t + horizonMonths < c.length; t++) {
    const actual = label((c[t + horizonMonths] / c[t] - 1) * 100, stableBandPct);
    mix[actual]++;
    for (const [k, f] of Object.entries(rules)) if (f(t) === actual) hits[k]++;
    n++;
  }
  const pct = (x: number) => Math.round((x / n) * 1000) / 10;
  return {
    horizonMonths,
    stableBandPct,
    periods: n,
    from: m[start].date.slice(0, 7),
    to: m[c.length - 1 - horizonMonths].date.slice(0, 7),
    actualMix: { up: pct(mix.up), down: pct(mix.down), stable: pct(mix.stable) },
    rules: Object.entries(hits).map(([rule, h]) => ({ rule, hitRatePct: pct(h), calls: n })).sort((a, b) => b.hitRatePct - a.hitRatePct),
  };
}

export function backtestText(b: Backtest | null): string {
  if (!b) return "Not enough history for a backtest.";
  return [
    `Backtest ${b.from} to ${b.to}, ${b.periods} monthly starting points, ${b.horizonMonths}-month outcome, stable band ±${b.stableBandPct}%:`,
    `Outcomes were up ${b.actualMix.up}%, down ${b.actualMix.down}%, stable ${b.actualMix.stable}% of the time.`,
    ...b.rules.map((r) => `${r.rule}: right ${r.hitRatePct}% of the time.`),
  ].join("\n");
}
