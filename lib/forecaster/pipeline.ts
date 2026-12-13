// The forecasting pipeline for ONE stock, run on the server.
//   prices -> trader numbers + backtest -> company story (condensed, cached) + headlines
//   -> every AI answers with evidence -> evidence checked -> combined -> final write-up
// Concept and method: Cherif. Ported from the standalone stock-forecaster prototype.
import "server-only";
import { backtestRules, backtestText } from "./backtest";
import { cached, DAY, HOUR, readCache, writeCache } from "./cache";
import { condenseHistory, quickSummary, type Condenser } from "./condense";
import { availableProviders, BUDGET, DISCLAIMER, type Provider } from "./config";
import { fetchPlanHeadlines, fetchWikipedia, findLogo, type CompanyText, type Headline } from "./data/company";
import { fetchPriceHistory } from "./data/yahoo";
import { demoCompany, demoHeadlines, demoLLMs, demoLogo, demoPrices } from "./demo";
import { computeFeatures, featuresToText } from "./features";
import { askModels, buildPrompt, combine, synthesize, type Forecast } from "./forecast";
import { computeIndicators } from "./indicators";
import { providerLLM, type LLM } from "./llm";
import { recordForecast } from "../track/record";

export type Step = "prices" | "company" | "history" | "ais" | "writeup";

export type ForecastEvent =
  | { type: "step"; step: Step }
  | { type: "ai"; provider: string; ok: boolean; seconds: number; direction?: string; error?: string }
  | { type: "done"; forecast: PublicForecast }
  | { type: "error"; message: string };

/** What the browser receives: no raw provider error text, no internal details. */
export type PublicForecast = Omit<Forecast, "failures"> & { failures: { model: string; error: string }[] };

export interface RunOptions {
  horizon: number;
  /** Fake prices, company and AIs: works offline, with no keys. */
  demo?: boolean;
  onEvent?: (e: ForecastEvent) => void;
  /** Lets slow background work (history summary) finish after the response, e.g. Next.js `after`. */
  onBackground?: (job: Promise<unknown>) => void;
  budget?: Partial<typeof BUDGET>;
  /** Who asked: a visitor, or the daily auto-forecast job. Saved with the track record. */
  trackSource?: "auto" | "visitor";
}

export class UserError extends Error {}

const ms = (t: number) => `${((Date.now() - t) / 1000).toFixed(1)}s`;
const withTimeout = <T,>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
  Promise.race([p.catch(() => fallback), new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

export const providerName = (model: string) => {
  const id = model.replace(/^demo:/, "").split(":")[0];
  return ({ gemini: "Gemini", groq: "Groq" } as Record<string, string>)[id] ?? id;
};

export function toPublic(f: Forecast): PublicForecast {
  return { ...f, failures: f.failures.map(({ model, error }) => ({ model, error })) };
}

export function forecastKey(symbol: string, horizon: number, names: string[]) {
  const today = new Date().toISOString().slice(0, 10);
  return `${symbol}-${today}-h${horizon}-${[...names].sort().join("+")}`;
}

/** Today's saved forecast for this stock, if any: returned instantly, costs no AI call. */
export async function cachedForecast(symbol: string, horizon: number, demo = false): Promise<PublicForecast | null> {
  if (demo) return null;
  const names = availableProviders().map((p) => providerLLM(p).name);
  if (!names.length) return null;
  const hit = await readCache<PublicForecast>("forecast", forecastKey(symbol, horizon, names));
  return hit ? { ...hit, cached: true } : null;
}

export async function forecastSymbol(symbol: string, o: RunOptions): Promise<PublicForecast> {
  const { horizon, demo = false } = o;
  const B = { ...BUDGET, ...o.budget };
  const emit = (e: ForecastEvent) => {
    try {
      o.onEvent?.(e);
    } catch {}
  };
  const t0 = Date.now();
  const timings: Record<string, string> = {};

  const providers: Provider[] = demo ? [] : availableProviders();
  const llms: LLM[] = demo ? demoLLMs(symbol).slice(0, 2) : providers.map(providerLLM);
  if (!llms.length) throw new UserError("The forecast engine is not configured yet: the site owner must add a GEMINI_API_KEY or GROQ_API_KEY on the server.");

  const key = forecastKey(symbol, horizon, llms.map((l) => l.name));
  if (!demo) {
    const hit = await readCache<PublicForecast>("forecast", key);
    if (hit) return { ...hit, cached: true, timings: { total: ms(t0) } };
  }

  emit({ type: "step", step: "prices" });
  const prices = demo ? demoPrices(symbol) : await fetchPriceHistory(symbol);
  if (prices.monthly.length < 2 || prices.daily.length < 30) throw new UserError(`Not enough price history for ${symbol} yet to make a forecast.`);
  timings.prices = ms(t0);
  const features = computeFeatures(prices, horizon);
  const indicators = computeIndicators(prices.daily.length > 60 ? prices.daily : prices.monthly, prices.currency);
  const backtest = backtestRules(prices.monthly, horizon, features.stableBandPct);

  // Company story and logo change rarely (cached 30 days); headlines daily.
  emit({ type: "step", step: "company" });
  const t1 = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const [story, headlines]: [CompanyText | null, Headline[]] = demo
    ? [demoCompany(symbol), demoHeadlines(symbol)]
    : await Promise.all([
        withTimeout(cached("company", symbol, 30 * DAY, () => fetchWikipedia(prices.name)), 6_000, null),
        withTimeout(cached("news", `${symbol}-${today}`, 12 * HOUR, () => fetchPlanHeadlines(prices.name)), 6_000, [] as Headline[]),
      ]);
  const logoJob = demo ? Promise.resolve(demoLogo(symbol)) : withTimeout(cached("logo", symbol, 30 * DAY, () => findLogo(symbol, story)), 6_000, null);
  timings.company = ms(t1);

  // Gemini (big context) reads the whole article in ONE call; the result is cached for 90 days.
  emit({ type: "step", step: "history" });
  const t2 = Date.now();
  const condensers: Condenser[] = demo
    ? [{ llm: llms[0], chunkChars: 12_000 }]
    : [...providers]
        .sort((a, b) => Number(b.bigContext) - Number(a.bigContext))
        .map((p) => ({ llm: providerLLM(p), chunkChars: p.bigContext ? 400_000 : 12_000 }));
  const timeline = story
    ? await condenseHistory(condensers, story.text, symbol, B.historyWaitMs, o.onBackground).catch(() => quickSummary(story.text))
    : "(no company history found)";
  const logo = await logoJob;
  timings.history = ms(t2);

  const indicatorText = [
    ...indicators.facts,
    `Typical yearly swing (volatility) ${features.annualVolPct}%. Over ${horizon} months a normal move is about ±${Math.round(features.annualVolPct * Math.sqrt(horizon / 12))}%.`,
  ].join("\n");
  const prompt = buildPrompt({
    name: prices.name,
    symbol,
    horizonMonths: horizon,
    stableBandPct: features.stableBandPct,
    priceText: featuresToText(prices, features),
    indicatorText,
    backtestText: backtestText(backtest),
    timeline,
    headlines: headlines.map((h) => `${h.date} ${h.title}`).join("\n"),
  });

  emit({ type: "step", step: "ais" });
  const t3 = Date.now();
  const { models, failures } = await askModels(llms, prompt, B.aiMs, (name, s, v, err) =>
    emit({ type: "ai", provider: providerName(name), ok: !!v, seconds: Math.round(s * 10) / 10, direction: v?.direction, error: err }),
  );
  timings.ais = ms(t3);

  const base: Omit<Forecast, "synthesis"> = {
    symbol,
    name: prices.name,
    exchange: prices.exchange,
    currency: prices.currency,
    logo: logo && /^(https:|data:image\/svg\+xml;base64,)/.test(logo) ? logo : null,
    source: story?.source ?? null,
    asOf: features.lastDate,
    price: indicators.price,
    horizonMonths: horizon,
    stableBandPct: features.stableBandPct,
    annualVolPct: features.annualVolPct,
    ...combine(models),
    answered: models.length,
    asked: llms.length,
    baseline: features.baseline,
    indicators,
    backtest,
    models,
    failures,
    chart: {
      daily: prices.daily.map((b) => ({ date: b.date, close: Math.round(b.close * 100) / 100 })),
      monthly: prices.monthly.map((b) => ({ date: b.date, close: Math.round(b.close * 1000) / 1000 })),
    },
    demo,
    disclaimer: DISCLAIMER,
  };

  // Final write-up by the AI whose view matches the verdict best.
  emit({ type: "step", step: "writeup" });
  const t4 = Date.now();
  const best = [...models].filter((m) => m.direction === base.direction).sort((a, b) => b.confidence - a.confidence)[0];
  const writer = best ? (llms.find((l) => l.name === best.model) ?? null) : null;
  const left = B.totalMs - (Date.now() - t0);
  const synthesis = await synthesize(writer, base, indicatorText + "\n" + backtestText(backtest), Math.min(B.writeupMs, Math.max(0, left)));
  timings.writeup = ms(t4);
  timings.total = ms(t0);
  const result = toPublic({ ...base, synthesis, timings, headlines: headlines.filter((h) => h.link).slice(0, 6) } as Forecast);
  // Only keep forecasts where at least one AI answered; failures should be retried soon.
  if (!demo && models.length) {
    // Public track record: saved now, scored by the daily job once the horizon has passed.
    result.track = await recordForecast(result, new Date(), o.trackSource ?? "visitor");
    await writeCache("forecast", key, result, 12 * HOUR);
  }
  return result;
}
