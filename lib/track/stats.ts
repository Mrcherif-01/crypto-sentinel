// Public track record, part 3: the honest numbers. Pure functions, no server code,
// so the page, the API and the tests all use exactly the same maths.
import type { Direction } from "../forecaster/features";
import type { TrackRecord } from "./record";

export interface PredictorScore {
  key: string;
  label: string;
  kind: "ai" | "baseline";
  right: number;
  total: number;
  ratePct: number;
  /** 95% Wilson interval: the true hit rate is very likely between these two numbers. */
  lowPct: number;
  highPct: number;
}

export interface Comparison {
  baseline: string;
  /** Forecasts where both had an answer. */
  n: number;
  aiOnly: number; // AI right, rule wrong
  ruleOnly: number; // rule right, AI wrong
  /** "better" / "worse" only when the gap is larger than chance (paired sign test, 95%). */
  result: "better" | "worse" | "no-difference" | "too-few";
}

export interface GroupStats {
  n: number;
  predictors: PredictorScore[];
  comparisons: Comparison[];
  mix: Record<Direction, number>; // what actually happened
}

export interface RecentRow {
  id: string;
  symbol: string;
  name: string;
  horizonMonths: number;
  asOf: string;
  dueDate: string;
  price: number;
  currency: string;
  direction: Direction;
  confidence: number;
  models: { provider: string; direction: Direction }[];
  momentum: Direction;
  movePct: number | null;
  actual: Direction | null;
  right: boolean | null;
  void: string | null;
}

export interface TrackStats {
  generatedAt: string;
  tracked: number; // every forecast ever saved
  pending: number; // still waiting for their end date
  nextDue: string | null;
  scored: number;
  voided: number;
  groups: Record<string, GroupStats>; // "all", "1", "3", "6", "12"
  recent: RecentRow[];
  demo?: boolean;
}

/** Below this many results we say plainly that nothing can be concluded yet. */
export const MIN_RESULTS = 30;

export function wilson(right: number, total: number, z = 1.96): [number, number] {
  if (!total) return [0, 0];
  const p = right / total;
  const d = 1 + (z * z) / total;
  const c = (p + (z * z) / (2 * total)) / d;
  const m = (z * Math.sqrt((p * (1 - p)) / total + (z * z) / (4 * total * total))) / d;
  return [Math.max(0, c - m), Math.min(1, c + m)];
}

const r1 = (x: number) => Math.round(x * 1000) / 10;

function score(key: string, label: string, kind: PredictorScore["kind"], right: number, total: number): PredictorScore {
  const [lo, hi] = wilson(right, total);
  return { key, label, kind, right, total, ratePct: total ? r1(right / total) : 0, lowPct: r1(lo), highPct: r1(hi) };
}

/** Paired sign test (McNemar): only the forecasts where exactly one of the two was right count. */
export function compare(baseline: string, pairs: [boolean, boolean][]): Comparison {
  const aiOnly = pairs.filter(([a, b]) => a && !b).length;
  const ruleOnly = pairs.filter(([a, b]) => !a && b).length;
  const d = aiOnly + ruleOnly;
  let result: Comparison["result"] = "too-few";
  if (pairs.length >= MIN_RESULTS) {
    const z = d ? (aiOnly - ruleOnly) / Math.sqrt(d) : 0;
    result = z > 1.96 ? "better" : z < -1.96 ? "worse" : "no-difference";
  }
  return { baseline, n: pairs.length, aiOnly, ruleOnly, result };
}

function group(recs: TrackRecord[]): GroupStats {
  const scored = recs.filter((r) => r.outcome);
  const hit = (d: Direction, r: TrackRecord) => d === r.outcome!.actual;
  const byProvider = new Map<string, [number, number]>();
  for (const r of scored) {
    // One vote per provider per forecast (a provider answers once per forecast).
    const seen = new Set<string>();
    for (const m of r.models) {
      if (seen.has(m.provider)) continue;
      seen.add(m.provider);
      const t = byProvider.get(m.provider) ?? [0, 0];
      byProvider.set(m.provider, [t[0] + Number(hit(m.direction, r)), t[1] + 1]);
    }
  }
  const count = (f: (r: TrackRecord) => boolean) => scored.filter(f).length;
  const predictors = [
    score("combined", "Combined AI verdict", "ai", count((r) => hit(r.direction, r)), scored.length),
    ...[...byProvider.entries()].sort().map(([p, [right, total]]) => score(`ai:${p}`, `${p} alone`, "ai", right, total)),
    score("momentum", "Momentum rule (no AI)", "baseline", count((r) => hit(r.baselines.momentum, r)), scored.length),
    score("always-up", "Always say UP (no AI)", "baseline", count((r) => r.outcome!.actual === "up"), scored.length),
  ];
  const comparisons = [
    compare("Momentum rule", scored.map((r) => [hit(r.direction, r), hit(r.baselines.momentum, r)])),
    compare("Always say UP", scored.map((r) => [hit(r.direction, r), r.outcome!.actual === "up"])),
  ];
  const mix = { up: 0, down: 0, stable: 0 } as Record<Direction, number>;
  for (const r of scored) mix[r.outcome!.actual]++;
  return { n: scored.length, predictors, comparisons, mix };
}

export function toRow(r: TrackRecord): RecentRow {
  return {
    id: r.id,
    symbol: r.symbol,
    name: r.name,
    horizonMonths: r.horizonMonths,
    asOf: r.asOf,
    dueDate: r.dueDate,
    price: r.price,
    currency: r.currency,
    direction: r.direction,
    confidence: r.confidence,
    models: r.models.map((m) => ({ provider: m.provider, direction: m.direction })),
    momentum: r.baselines.momentum,
    movePct: r.outcome?.movePct ?? null,
    actual: r.outcome?.actual ?? null,
    right: r.outcome ? r.outcome.actual === r.direction : null,
    void: r.void?.reason ?? null,
  };
}

export function computeStats(recs: TrackRecord[], o: { tracked: number; pending: number; nextDue: string | null; now?: Date; recent?: number; demo?: boolean }): TrackStats {
  const groups: Record<string, GroupStats> = { all: group(recs) };
  for (const h of [1, 3, 6, 12]) groups[String(h)] = group(recs.filter((r) => r.horizonMonths === h));
  // Newest end date first: the latest results at the top.
  const done = recs.filter((r) => r.outcome || r.void).sort((a, b) => (a.dueDate < b.dueDate ? 1 : a.dueDate > b.dueDate ? -1 : a.id < b.id ? 1 : -1));
  return {
    generatedAt: (o.now ?? new Date()).toISOString(),
    tracked: o.tracked,
    pending: o.pending,
    nextDue: o.nextDue,
    scored: recs.filter((r) => r.outcome).length,
    voided: recs.filter((r) => r.void).length,
    groups,
    recent: done.slice(0, o.recent ?? 60).map(toRow),
    ...(o.demo ? { demo: true } : {}),
  };
}

/** One honest sentence for the top of the page and the forecast badge. */
export function headline(g: GroupStats | undefined, horizonLabel = ""): string {
  if (!g || !g.n) return "No forecast has reached its end date yet, so there are no results to show.";
  const ai = g.predictors.find((p) => p.key === "combined")!;
  const mom = g.predictors.find((p) => p.key === "momentum")!;
  const base = `The AIs were right ${ai.ratePct}% of the time on ${g.n} scored${horizonLabel} forecast${g.n > 1 ? "s" : ""} (the simple momentum rule: ${mom.ratePct}%).`;
  if (g.n < MIN_RESULTS) return `${base} That is too few results to conclude anything yet.`;
  const c = g.comparisons[0];
  return `${base} ${c.result === "better" ? "That is better than the rule by more than chance." : c.result === "worse" ? "That is worse than the rule by more than chance." : "The gap is within what luck alone could explain."}`;
}
