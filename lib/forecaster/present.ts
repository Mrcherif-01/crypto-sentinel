// Plain-language helpers shared by the forecast page (browser) and tests.
// Ported from the stock-forecaster prototype's report.ts. No server code here.
import type { Direction } from "./features";
import type { Forecast, Reason } from "./forecast";

type F = Pick<Forecast, "direction" | "consensus" | "name" | "horizonMonths" | "agreement" | "models" | "price" | "currency" | "expectedMovePct" | "stableBandPct" | "indicators"> & { asked?: number; answered?: number };

export const WORD: Record<Direction, string> = { up: "go UP", down: "go DOWN", stable: "stay about the SAME" };
export const SHORT: Record<Direction, string> = { up: "UP", down: "DOWN", stable: "STABLE" };
export const COLOR: Record<Direction, string> = { up: "#62e6b5", down: "#ff7185", stable: "#f5c451" };

export function strength(conf: number): string {
  if (conf >= 0.55) return "fairly confident";
  if (conf >= 0.35) return "moderately confident";
  return "low confidence, close to a coin flip";
}

/** Honest headline: says when the AIs disagree or when only one answered. */
export function verdictPhrase(f: F): string {
  const w = WORD[f.direction];
  switch (f.consensus) {
    case "split":
      return `AIs are split, leaning to ${w}`;
    case "single":
      return `one AI says it will ${w}`;
    default:
      return `likely to ${w}`;
  }
}

export function verdict(f: F): string {
  return `${f.name}: ${verdictPhrase(f)} over the next ${f.horizonMonths} months${f.consensus === "all" ? " (all AIs agree)" : ""}`;
}

export function badgeText(f: F): string {
  const s = { up: "UP", down: "DOWN", stable: "STABLE" }[f.direction];
  return f.consensus === "split" ? `LEANING ${s}` : f.consensus === "single" ? `${s}?` : s;
}

export function answeredText(f: F): string {
  const asked = f.asked ?? f.answered ?? f.models.length;
  const answered = f.answered ?? f.models.length;
  return `${answered} of ${asked} AI${asked === 1 ? "" : "s"} answered, ${f.agreement.split("/")[0]} of them say ${{ up: "UP", down: "DOWN", stable: "STABLE" }[f.direction]}`;
}

export function band(f: F): string {
  return f.direction === "stable"
    ? `"Same" means within ±${f.stableBandPct}% of today's price`
    : `meaning more than ${f.stableBandPct}% ${f.direction === "up" ? "up" : "down"} from today`;
}

export const sign = (x: number) => (x > 0 ? "+" : "") + x;
export const fmtPrice = (x: number) => (x >= 1000 ? x.toFixed(0) : x >= 100 ? x.toFixed(1) : x.toFixed(2));

export function targetText(f: F): string | null {
  if (!f.expectedMovePct) return null;
  const [lo, hi] = f.expectedMovePct;
  return `${sign(lo)}% to ${sign(hi)}%, about ${fmtPrice(f.price * (1 + lo / 100))} to ${fmtPrice(f.price * (1 + hi / 100))} ${f.currency}`;
}

/** Best reasons from the AIs that agree with the verdict: checked facts first, never unverified ones. */
export function topReasons(f: F, n = 4): Reason[] {
  const out: Reason[] = [];
  const seen = new Set<string>();
  const agree = f.models.filter((m) => m.direction === f.direction).sort((a, b) => b.confidence - a.confidence);
  const pool = agree.flatMap((m) => m.reasons).filter((r) => r.grounding !== "unverified");
  pool.sort((a, b) => Number(b.grounding === "verified") - Number(a.grounding === "verified"));
  for (const r of pool) {
    const k = r.point.toLowerCase().replace(/\W/g, "").slice(0, 24);
    if (!seen.has(k) && out.length < n) {
      seen.add(k);
      out.push(r);
    }
  }
  return out;
}

/** Reasons as plain strings. */
export const reasons = (f: F, n = 3) => topReasons(f, n).map((r) => r.point);

const median = (xs: number[]) => {
  const s = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!s.length) return null;
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

export function levels(f: F) {
  const sane = (x: number | null) => (x != null && x > f.price * 0.3 && x < f.price * 3 ? x : NaN);
  return {
    support: median(f.models.map((m) => sane(m.support))) ?? f.indicators.low52,
    resistance: median(f.models.map((m) => sane(m.resistance))) ?? f.indicators.high52,
  };
}

export const first = (f: F, pick: (m: Forecast["models"][number]) => string) =>
  f.models.filter((m) => m.direction === f.direction).sort((a, b) => b.confidence - a.confidence).map(pick).find(Boolean) ?? "";

export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const provider = (model: string) => {
  const id = model.replace(/^demo:/, "").split(":")[0];
  return ({ gemini: "Gemini", groq: "Groq", openrouter: "OpenRouter", mistral: "Mistral", xai: "Grok", grok: "Grok", cerebras: "Cerebras", github: "GitHub Models", nvidia: "NVIDIA" } as Record<string, string>)[id] ?? id;
};
export const noAnswer = (f: F) => f.models.length === 0;

