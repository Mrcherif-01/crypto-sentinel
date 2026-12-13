// Daily auto-forecast: so the track record fills even with no visitors, the server forecasts the
// 24 featured stocks itself, a few per day. This list is fixed in advance, so nobody picks the
// "easy" stocks, which also makes these results the cleanest ones on the page.
//
// Quota (free tiers, checked 2026-12-10, they change): one forecast = 2 AI votes + 1 short write-up,
// plus a one-off company-history summary per stock (cached 90 days). Default up to 4 forecasts per run
// (two at a time), one run per weekday: about 12-16 AI calls a day at most, under 3% of Gemini Flash-Lite's ~500/day and
// Groq's ~1,000/day. Auto forecasts also count against FORECAST_DAILY_LIMIT and stop at half of it,
// so visitors always keep at least half of the day's forecasts.
import "server-only";
import { incr } from "../forecaster/cache";
import { availableProviders } from "../forecaster/config";
import { forecastSymbol, type PublicForecast } from "../forecaster/pipeline";
import { DEFAULT_STOCKS } from "../stocks";
import { durable, kv } from "./kv";
import { KEYS } from "./record";

export const autoEnabled = () => process.env.AUTO_FORECAST?.trim() !== "0";
export const autoHorizons = () =>
  [...new Set((process.env.AUTO_FORECAST_HORIZONS ?? "1,3").split(",").map((x) => Number(x.trim())).filter((h) => [1, 3, 6, 12].includes(h)))];
export const autoPerRun = () => Math.min(8, Math.max(1, Number(process.env.AUTO_FORECAST_PER_RUN) || 4));
const dailyCap = () => Math.max(1, Number(process.env.FORECAST_DAILY_LIMIT) || 300);

export interface AutoRun {
  at: string;
  made: string[]; // "AAPL h1"
  alreadyTracked: number; // stock+horizon pairs still waiting for a result
  failed: string[];
  stoppedBy: "" | "per-run limit" | "time" | "daily share" | "not configured";
}

type Run = (symbol: string, horizon: number) => Promise<PublicForecast>;

export async function runAutoForecast(o: { now?: Date; budgetMs?: number; perRun?: number; run?: Run; onBackground?: (job: Promise<unknown>) => void } = {}): Promise<AutoRun> {
  const now = o.now ?? new Date();
  const t0 = Date.now();
  const out: AutoRun = { at: now.toISOString(), made: [], alreadyTracked: 0, failed: [], stoppedBy: "" };
  if (!o.run && (!availableProviders().length || !durable())) {
    out.stoppedBy = "not configured";
    return out;
  }
  const run: Run = o.run ?? ((symbol, horizon) => forecastSymbol(symbol, { horizon, trackSource: "auto", onBackground: o.onBackground }));
  const store = kv();

  // Shortest horizon first: its results arrive soonest. Start the list at a different stock each day.
  const shift = Math.floor(now.getTime() / 86_400_000) % DEFAULT_STOCKS.length;
  const stocks = [...DEFAULT_STOCKS.slice(shift), ...DEFAULT_STOCKS.slice(0, shift)].map((s) => s.symbol);
  const todo: [string, number][] = [];
  for (const h of autoHorizons().sort((a, b) => a - b))
    for (const s of stocks) {
      if (await store.get(KEYS.open(s, h))) out.alreadyTracked++;
      else todo.push([s, h]);
    }

  const limit = o.perRun ?? autoPerRun();
  const today = now.toISOString().slice(0, 10);
  // Two at a time: one forecast takes 10-40 s and the job must end within Vercel's 60 s.
  for (let i = 0; i < todo.length; i += 2) {
    if (out.made.length + out.failed.length >= limit) { out.stoppedBy = "per-run limit"; break; }
    if (Date.now() - t0 > (o.budgetMs ?? 15_000)) { out.stoppedBy = "time"; break; }
    const pair = todo.slice(i, i + Math.min(2, limit - out.made.length - out.failed.length));
    const allowed: [string, number][] = [];
    for (const p of pair) {
      if ((await incr("fc-global", today, 90_000)) > dailyCap() / 2) { out.stoppedBy = "daily share"; break; }
      allowed.push(p);
    }
    await Promise.all(
      allowed.map(async ([symbol, h]) => {
        try {
          const f = await run(symbol, h);
          if (f.track?.saved) out.made.push(`${symbol} h${h}`);
          else out.failed.push(`${symbol} h${h}: ${f.models.length ? "not saved" : "no AI answered"}`);
        } catch (e) {
          out.failed.push(`${symbol} h${h}: ${String((e as Error)?.message ?? e).slice(0, 80)}`);
        }
      }),
    );
    if (out.stoppedBy) break;
  }
  await store.set(KEYS.lastAuto, JSON.stringify(out)).catch(() => {});
  return out;
}
