// POST /api/forecast  {"symbol":"AAPL","horizon":3}
// Streams progress as newline-delimited JSON, then the forecast. Keys stay on the server.
import { after, NextResponse } from "next/server";
import { availableProviders, HORIZONS } from "@/lib/forecaster/config";
import { incr } from "@/lib/forecaster/cache";
import { isValidSymbol } from "@/lib/forecaster/data/yahoo";
import { cachedForecast, forecastSymbol, UserError, type ForecastEvent } from "@/lib/forecaster/pipeline";
import { fetchPriceHistory, NotFoundError } from "@/lib/forecaster/data/yahoo";
import { isDemoMode, isDemoSymbol } from "@/lib/demo-market";
import { BodyError, crossSiteRefusal, rateLimit, readJson } from "@/lib/security";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const dailyCap = () => Math.max(1, Number(process.env.FORECAST_DAILY_LIMIT) || 300);

export async function POST(req: Request) {
  const refused = crossSiteRefusal(req);
  if (refused) return refused;

  let body: any;
  try {
    body = await readJson(req, 2_000);
  } catch (e) {
    return NextResponse.json({ error: e instanceof BodyError ? e.message : "Bad request." }, { status: 400 });
  }
  const symbol = typeof body?.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
  const horizon = Number(body?.horizon ?? 3);
  if (!isValidSymbol(symbol)) return NextResponse.json({ error: "Invalid ticker." }, { status: 400 });
  if (!(HORIZONS as readonly number[]).includes(horizon)) return NextResponse.json({ error: `Horizon must be one of ${HORIZONS.join(", ")} months.` }, { status: 400 });
  const demo = isDemoMode() || isDemoSymbol(symbol);

  // Cheap guard for everyone, including cached answers.
  const burst = await rateLimit(req, [{ name: "fc-any", max: 20, windowS: 60 }]);
  if (burst) return burst;

  // Today's saved forecast: instant, costs no AI call, not counted against the daily limits.
  const hit = await cachedForecast(symbol, horizon, demo);
  if (hit) return stream(async (send) => send({ type: "done", forecast: hit }));

  // New forecasts spend free AI quota: per-visitor limits plus a site-wide daily cap.
  if (!demo && availableProviders().length) {
    const limited = await rateLimit(req, [
      { name: "fc-new-min", max: 3, windowS: 60 },
      { name: "fc-new-day", max: 25, windowS: 86_400 },
    ]);
    if (limited) return limited;
    // Check the ticker really exists BEFORE spending the site-wide daily quota, so made-up tickers
    // cannot use up everyone's forecasts. Prices are cached, the pipeline reuses this download.
    try {
      await fetchPriceHistory(symbol);
    } catch (e) {
      if (e instanceof NotFoundError) return NextResponse.json({ error: "No stock found for this ticker. Check the spelling and the exchange suffix (for example MC.PA for Paris)." }, { status: 404 });
      return NextResponse.json({ error: "Stock prices are unavailable right now. Please try again in a minute." }, { status: 502 });
    }
    const today = new Date().toISOString().slice(0, 10);
    if ((await incr("fc-global", today, 90_000)) > dailyCap()) {
      return NextResponse.json({ error: "The site reached its forecast limit for today (free AI quota). Forecasts already made today still open instantly. Please try again tomorrow." }, { status: 429 });
    }
  }

  return stream(async (send) => {
    const forecast = await forecastSymbol(symbol, {
      horizon,
      demo,
      onEvent: send,
      onBackground: (job) => after(() => job),
    });
    send({ type: "done", forecast });
  });
}

function stream(run: (send: (e: ForecastEvent) => void) => Promise<void>) {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (e: ForecastEvent) => {
        if (open) controller.enqueue(enc.encode(JSON.stringify(e) + "\n"));
      };
      try {
        await run(send);
      } catch (e) {
        const message =
          e instanceof UserError ? e.message : e instanceof NotFoundError ? "No stock found for this ticker. Check the spelling and the exchange suffix (for example MC.PA for Paris)." : "The forecast could not be completed right now. Please try again in a minute.";
        if (!(e instanceof UserError || e instanceof NotFoundError)) console.error("forecast failed:", (e as Error)?.message);
        send({ type: "error", message });
      } finally {
        open = false;
        controller.close();
      }
    },
  });
  return new Response(body, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}
