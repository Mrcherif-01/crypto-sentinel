import { NextResponse } from "next/server";
import { fetchQuote, isValidSymbol, type Quote } from "@/lib/forecaster/data/yahoo";
import { demoQuote, isDemoMode, isDemoSymbol } from "@/lib/demo-market";
import { rateLimit } from "@/lib/security";
import { DEFAULT_STOCKS } from "@/lib/stocks";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const limited = await rateLimit(req, [{ name: "quotes", max: 60, windowS: 60 }]);
  if (limited) return limited;
  const raw = new URL(req.url).searchParams.get("symbols");
  // Custom lists reach Yahoo for every unknown ticker: a tighter limit so the server is not used to hammer it.
  if (raw) {
    const custom = await rateLimit(req, [{ name: "quotes-custom", max: 20, windowS: 60 }]);
    if (custom) return custom;
  }
  const symbols = raw
    ? [...new Set(raw.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean))]
    : DEFAULT_STOCKS.map((d) => d.symbol);
  if (symbols.length > 30 || !symbols.every(isValidSymbol)) {
    return NextResponse.json({ error: "Up to 30 valid tickers, separated by commas." }, { status: 400 });
  }
  const demo = isDemoMode();
  const results = await Promise.allSettled(symbols.map((s) => (demo || isDemoSymbol(s) ? Promise.resolve(demoQuote(s)) : fetchQuote(s))));
  const items = results.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value as Quote] : []));
  if (!items.length && symbols.length) return NextResponse.json({ error: "Stock prices are unavailable right now. Please try again in a minute." }, { status: 502 });
  return NextResponse.json(
    { updatedAt: new Date().toISOString(), demo, items },
    { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=60" } },
  );
}
