// Asks every configured AI the same question, validates each answer against a schema,
// checks the evidence against our data, then combines the answers.
import { MAX_CONFIDENCE } from "./config";
import type { Backtest } from "./backtest";
import type { Direction, PriceFeatures } from "./features";
import { makeChecker, type Grounding } from "./grounding";
import type { Indicators } from "./indicators";
import { extractJson, friendlyError, redactKeys, type LLM } from "./llm";
import type { TrackInfo } from "../track/record";

export interface Reason {
  point: string;
  evidence: string;
  grounding: Grounding;
}

export interface ModelView {
  model: string;
  direction: Direction;
  confidence: number; // 0..MAX_CONFIDENCE
  expectedMovePct: [number, number]; // low..high over the horizon
  headline: string; // one plain sentence
  reasons: Reason[];
  bullCase: string;
  bearCase: string;
  catalysts: string[];
  support: number | null;
  resistance: number | null;
  invalidation: string;
}

export interface Synthesis {
  plain: string; // for newcomers
  trader: string; // for traders, with numbers
  by: string; // model name, or "rules" when written by code
}

export interface ChartData {
  daily: { date: string; close: number }[]; // last ~2 years
  monthly: { date: string; close: number }[]; // whole life
}

export interface Forecast {
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  logo: string | null;
  source: string | null; // where the company story came from
  asOf: string;
  price: number;
  horizonMonths: number;
  stableBandPct: number;
  annualVolPct: number;
  direction: Direction;
  confidence: number;
  agreement: string; // e.g. "3/4 models"
  /** all: every answering AI agrees (2+); majority: more than half; split: no majority; single: only one AI answered; none. */
  consensus: Consensus;
  answered: number; // AIs that gave a usable answer
  asked: number; // AIs we asked
  expectedMovePct: [number, number] | null; // median of the agreeing models
  baseline: PriceFeatures["baseline"];
  indicators: Indicators;
  backtest: Backtest | null;
  synthesis: Synthesis | null;
  models: ModelView[];
  failures: { model: string; error: string; detail?: string }[];
  chart: ChartData;
  demo: boolean;
  disclaimer: string;
  /** Seconds spent per step, for the speed report. */
  timings?: Record<string, string>;
  /** True when this is today's saved forecast, returned instantly. */
  cached?: boolean;
  /** Recent headlines the AIs read, with links, so people can check them. */
  headlines?: { title: string; date: string; link: string }[];
  /** Public track record: whether this forecast is saved to be scored, and when. */
  track?: TrackInfo | null;
}

const DIRECTIONS: Direction[] = ["up", "down", "stable"];
export type Consensus = "all" | "majority" | "split" | "single" | "none";

export function buildPrompt(args: {
  name: string;
  symbol: string;
  horizonMonths: number;
  stableBandPct: number;
  priceText: string;
  indicatorText: string;
  backtestText: string;
  timeline: string;
  headlines: string;
}): string {
  return `Company: ${args.name} (${args.symbol})
Question: over the next ${args.horizonMonths} months, will the share price go UP (more than +${args.stableBandPct}%), go DOWN (more than -${args.stableBandPct}%), or stay STABLE (within ±${args.stableBandPct}%)?

=== TECHNICAL PICTURE (computed from real prices) ===
${args.indicatorText}

=== PRICE HISTORY SINCE LISTING ===
${args.priceText}

=== HOW SIMPLE RULES DID ON THIS STOCK (backtest) ===
${args.backtestText}

=== COMPANY HISTORY (condensed, founding to today) ===
${args.timeline}

=== RECENT HEADLINES ON PLANS / GUIDANCE (last 90 days) ===
${args.headlines || "(none found)"}

Rules:
- Ground every reason in the data above. "evidence" must quote a number, date or fact that appears above. Never invent numbers, events, earnings figures or dates. If the data is thin, say so and lower confidence.
- Weigh both sides: trend and momentum, valuation clues in the history, catalysts in the headlines, and risks.
- Markets are close to random over a few months. Confidence above 0.6 needs strong, specific evidence.
- support / resistance: price levels in the stock's currency, taken from the data above (e.g. 52-week low/high, moving averages).
- Reply with JSON only, exactly this shape:
{"direction":"up|down|stable","confidence":0.0-${MAX_CONFIDENCE},"expected_move_pct":[low,high],
"headline":"one plain sentence a beginner understands",
"reasons":[{"point":"short claim","evidence":"number or fact from the data"}],
"bull_case":"best case in one sentence","bear_case":"worst case in one sentence",
"catalysts":["upcoming events that could move the price, from the headlines"],
"support":number,"resistance":number,
"invalidation":"what would prove this view wrong"}
Give 3 to 5 reasons.`;
}

const EXAMPLE =
  '{"direction":"stable","confidence":0.4,"expected_move_pct":[-3,4],"headline":"Solid business but no clear catalyst.","reasons":[{"point":"Price is between its averages","evidence":"50-day average 101.2 vs 200-day 99.8"}],"bull_case":"Earnings beat lifts it to the 52-week high.","bear_case":"Market sell-off takes it to the 52-week low.","catalysts":["Q4 results"],"support":95,"resistance":110,"invalidation":"Close below the 200-day average"}';

const SYSTEM = `You are a careful equity analyst who writes for both professional traders and complete beginners. You give a probabilistic directional view, never certainty, every claim is backed by the data you were given, and you output strict JSON.`;

const str = (x: unknown, max = 300) => (typeof x === "string" ? x.trim().slice(0, max) : "");
const num = (x: unknown) => (x !== null && x !== "" && Number.isFinite(Number(x)) ? Number(x) : null);

export function validateView(model: string, raw: unknown, check: (s: string) => Grounding = () => "qualitative"): ModelView {
  const o = raw as any;
  const direction = String(o?.direction ?? "").toLowerCase() as Direction;
  if (!DIRECTIONS.includes(direction)) throw new Error(`bad direction "${o?.direction}"`);
  let confidence = Number(o?.confidence);
  if (!Number.isFinite(confidence)) throw new Error("bad confidence");
  if (confidence > 1) confidence /= 100; // some models answer 65 instead of 0.65
  confidence = Math.max(0, Math.min(MAX_CONFIDENCE, confidence));
  const mv = Array.isArray(o?.expected_move_pct) ? o.expected_move_pct.map(Number) : [NaN, NaN];
  const lo = Number.isFinite(mv[0]) ? mv[0] : 0;
  const hi = Number.isFinite(mv[1]) ? mv[1] : lo;

  // Accept the {point, evidence} shape and the older plain "drivers" list.
  const rawReasons: any[] = Array.isArray(o?.reasons) ? o.reasons : Array.isArray(o?.drivers) ? o.drivers : [];
  const reasons: Reason[] = rawReasons
    .slice(0, 5)
    .map((r) => {
      const point = typeof r === "string" ? r : str(r?.point, 200);
      const evidence = typeof r === "string" ? "" : str(r?.evidence, 250);
      return { point, evidence, grounding: check(`${evidence} ${point}`) };
    })
    .filter((r) => r.point);

  const list = (x: unknown) => (Array.isArray(x) ? x.map((s) => str(s, 160)).filter(Boolean).slice(0, 4) : []);
  return {
    model,
    direction,
    confidence: Math.round(confidence * 100) / 100,
    expectedMovePct: [Math.min(lo, hi), Math.max(lo, hi)],
    headline: str(o?.headline ?? o?.summary),
    reasons,
    bullCase: str(o?.bull_case),
    bearCase: str(o?.bear_case ?? (Array.isArray(o?.risks) ? o.risks[0] : "")),
    catalysts: list(o?.catalysts),
    support: num(o?.support),
    resistance: num(o?.resistance),
    invalidation: str(o?.invalidation),
  };
}

export function combine(views: ModelView[]): { direction: Direction; confidence: number; agreement: string; consensus: Consensus; expectedMovePct: [number, number] | null } {
  if (!views.length) return { direction: "stable", confidence: 0, agreement: "0/0 models", consensus: "none", expectedMovePct: null };
  const score: Record<Direction, number> = { up: 0, down: 0, stable: 0 };
  for (const v of views) score[v.direction] += v.confidence || 0.01;
  const direction = DIRECTIONS.reduce((a, b) => (score[b] > score[a] ? b : a));
  const agree = views.filter((v) => v.direction === direction);
  // Confidence = mean confidence of the winners, shrunk by how many models disagree.
  const mean = agree.reduce((a, v) => a + v.confidence, 0) / agree.length;
  const confidence = Math.round(mean * (agree.length / views.length) * 100) / 100;
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  };
  const expectedMovePct: [number, number] = [median(agree.map((v) => v.expectedMovePct[0])), median(agree.map((v) => v.expectedMovePct[1]))];
  const consensus: Consensus =
    views.length === 1 ? "single" : agree.length === views.length ? "all" : agree.length * 2 > views.length ? "majority" : "split";
  return { direction, confidence, agreement: `${agree.length}/${views.length} models`, consensus, expectedMovePct };
}

async function askOne(l: LLM, prompt: string, check: (s: string) => Grounding, timeoutMs: number): Promise<ModelView> {
  const deadline = Date.now() + timeoutMs;
  try {
    const text = await l.chat([{ role: "system", content: SYSTEM }, { role: "user", content: prompt }], { json: true, timeoutMs });
    return validateView(l.name, extractJson(text), check);
  } catch (first) {
    // A dead, slow or busy provider won't improve with a retry; neither will one with no time left.
    if (/HTTP 40[1-4]|HTTP 429|skipped|out of quota|rate limited|too slow|instead of data/.test((first as Error).message) || deadline - Date.now() < 4000) throw first;
    // One retry: plain text mode, a shorter instruction, and an example answer to copy.
    try {
      const text = await l.chat(
        [
          { role: "system", content: "Answer with ONE JSON object and nothing else. No markdown, no explanation." },
          { role: "user", content: prompt + "\n\nExample of a valid answer:\n" + EXAMPLE },
        ],
        { json: false, timeoutMs: deadline - Date.now() },
      );
      return validateView(l.name, extractJson(text), check);
    } catch (second) {
      throw new Error(`${(first as Error).message} | retry: ${(second as Error).message}`);
    }
  }
}

/** Ask every AI at once. Each one has `timeoutMs`; slow ones are dropped, never waited for. */
export async function askModels(
  llms: LLM[],
  prompt: string,
  timeoutMs = 20_000,
  onDone?: (name: string, seconds: number, view: ModelView | null, error?: string) => void,
): Promise<{ models: ModelView[]; failures: Forecast["failures"] }> {
  const check = makeChecker(prompt);
  const t0 = Date.now();
  const results = await Promise.allSettled(
    llms.map((l) =>
      askOne(l, prompt, check, timeoutMs).then(
        (v) => (onDone?.(l.name, (Date.now() - t0) / 1000, v), v),
        (e) => {
          onDone?.(l.name, (Date.now() - t0) / 1000, null, friendlyError(String(e?.message ?? e)));
          throw e;
        },
      ),
    ),
  );
  const models: ModelView[] = [];
  const failures: Forecast["failures"] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") return models.push(r.value);
    const detail = redactKeys(String(r.reason?.message ?? r.reason)).slice(0, 600);
    failures.push({ model: llms[i].name, error: friendlyError(detail), detail });
  });
  return { models, failures };
}

// ---- Final write-up: one extra call merges all AI views into two short texts.

const SYNTH_SYSTEM = `You merge several analysts' views into a final note. Use ONLY the facts and numbers given. Output strict JSON.`;

export async function synthesize(llm: LLM | null, f: Omit<Forecast, "synthesis">, factsText: string, timeoutMs = 8_000): Promise<Synthesis> {
  const fallback = ruleSynthesis(f);
  if (!llm || !f.models.length || timeoutMs <= 0) return fallback;
  const views = f.models.map((m) => ({
    direction: m.direction,
    confidence: m.confidence,
    headline: m.headline,
    reasons: m.reasons.filter((r) => r.grounding !== "unverified").map(({ point, evidence }) => ({ point, evidence })),
    bull: m.bullCase,
    bear: m.bearCase,
    catalysts: m.catalysts,
  }));
  const prompt = `Stock: ${f.name} (${f.symbol}). Combined verdict: ${f.consensus === "split" ? "AIs SPLIT, leaning " : ""}${f.direction.toUpperCase()} over ${f.horizonMonths} months, confidence ${Math.round(f.confidence * 100)}%, ${f.agreement} agree.${f.consensus === "split" ? " Say clearly that the AIs disagree and the outlook is uncertain." : ""}
FACTS:
${factsText}
ANALYST VIEWS (JSON):
${JSON.stringify(views)}

Write:
- "plain": 2-3 short sentences for someone who has never invested: what we expect and the main why, no jargon.
- "trader": 2-3 sentences for a trader: trend, key levels (support/resistance), momentum/RSI, catalyst, and what invalidates the view. Use numbers from FACTS only.
Reply: {"plain":"...","trader":"..."}`;
  try {
    const text = await llm.chat([{ role: "system", content: SYNTH_SYSTEM }, { role: "user", content: prompt }], { json: true, timeoutMs });
    const s = text.indexOf("{");
    const o = JSON.parse(text.slice(s, text.lastIndexOf("}") + 1));
    const check = makeChecker(prompt);
    const plain = str(o?.plain, 600);
    const trader = str(o?.trader, 600);
    if (!plain || !trader || check(trader) === "unverified" || check(plain) === "unverified") return fallback;
    return { plain, trader, by: llm.name };
  } catch {
    return fallback;
  }
}

/** Written by code from our own numbers: always correct, used when the AI write-up fails. */
export function ruleSynthesis(f: Omit<Forecast, "synthesis">): Synthesis {
  const i = f.indicators;
  const dirWord = { up: "rise", down: "fall", stable: "stay roughly flat" }[f.direction];
  const top = f.models.flatMap((m) => m.reasons).find((r) => r.grounding === "verified") ?? f.models[0]?.reasons[0];
  const plain = f.models.length
    ? `${f.consensus === "split" ? `The AIs disagree about ${f.name}; on balance they lean towards the shares going to ${dirWord}` : f.consensus === "single" ? `Only one AI answered: it expects ${f.name} shares to ${dirWord}` : `The AIs expect ${f.name} shares to ${dirWord}`} over the next ${f.horizonMonths} months (${f.agreement.replace(" models", "")} agree).${top ? ` Main reason: ${top.point.replace(/\.$/, "")}.` : ""} Treat this as an opinion, not a promise.`
    : `No AI gave a usable answer for ${f.name} this time.`;
  const trader = [
    `${i.trend === "unknown" ? "Trend unclear" : i.trend[0].toUpperCase() + i.trend.slice(1)}${i.sma50 ? ` (price ${i.price} vs 50d ${i.sma50} / 200d ${i.sma200})` : ""}.`,
    i.rsi14 != null ? `RSI ${i.rsi14} ${i.rsiLabel}.` : "",
    `52w range ${i.low52}-${i.high52}; ${i.fromHigh52Pct}% off the high.`,
  ]
    .filter(Boolean)
    .join(" ");
  return { plain, trader, by: "rules" };
}
