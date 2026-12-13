// DEMO_MODE only: made-up track record so the page can be previewed before real results exist.
// Every page and API response built from this is flagged demo: true and shows a large banner.
// Never used on the live site (DEMO_MODE must not be set on Vercel).
import type { Direction } from "../forecaster/features";
import { addMonthsPure } from "./dates";
import type { TrackRecord } from "./record";
import { computeStats, type TrackStats } from "./stats";

const DIRS: Direction[] = ["up", "down", "stable"];
const NAMES = ["DEMO-A", "DEMO-B", "DEMO-C"];

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
}

export function demoRecords(n = 84, now = new Date("2026-12-11T06:00:00Z")): TrackRecord[] {
  const r = rng(42);
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const out: TrackRecord[] = [];
  for (let i = 0; i < n; i++) {
    const h = pick([1, 3, 3, 3, 6]);
    const asOf = new Date(now.getTime() - (h * 31 + 5 + Math.floor(r() * 200)) * 86_400_000).toISOString().slice(0, 10);
    const band = 3 + Math.round(r() * 4);
    const move = Math.round((r() - 0.45) * 30 * 100) / 100;
    const actual: Direction = move > band ? "up" : move < -band ? "down" : "stable";
    const guess = (p: number): Direction => (r() < p ? actual : pick(DIRS.filter((d) => d !== actual)));
    const gem = guess(0.45);
    const groq = guess(0.4);
    const direction = r() < 0.6 ? gem : groq;
    const symbol = pick(NAMES);
    out.push({
      v: 1,
      id: `${symbol}-${asOf}-h${h}-${i}`,
      symbol,
      name: `Demo company ${symbol.slice(-1)} (fake)`,
      currency: "USD",
      madeAt: asOf + "T15:00:00.000Z",
      asOf,
      price: Math.round((20 + r() * 300) * 100) / 100,
      horizonMonths: h,
      dueDate: addMonthsPure(asOf, h),
      stableBandPct: band,
      direction,
      confidence: Math.round((0.25 + r() * 0.4) * 100) / 100,
      consensus: gem === groq ? "all" : "split",
      models: [
        { provider: "Gemini", model: "demo:gemini", direction: gem, confidence: 0.5 },
        { provider: "Groq", model: "demo:groq", direction: groq, confidence: 0.45 },
      ],
      baselines: { momentum: guess(0.38), alwaysUp: "up" },
      outcome: { scoredAt: now.toISOString(), startDate: asOf, endDate: addMonthsPure(asOf, h), startClose: 100, endClose: Math.round(100 * (1 + move / 100) * 100) / 100, movePct: move, actual },
    });
  }
  return out;
}

export function demoStats(now = new Date()): TrackStats {
  return computeStats(demoRecords(), { tracked: 131, pending: 47, nextDue: new Date(now.getTime() + 3 * 86_400_000).toISOString().slice(0, 10), now, demo: true });
}
