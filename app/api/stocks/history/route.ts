import { NextResponse } from "next/server";
import { fetchSeries, isValidSymbol, RANGES, type Range } from "@/lib/forecaster/data/yahoo";
import { demoQuote, demoSeries, isDemoMode, isDemoSymbol } from "@/lib/demo-market";
import { rateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const limited = await rateLimit(req, [{ name: "history", max: 60, windowS: 60 }]);
  if (limited) return limited;
  const p = new URL(req.url).searchParams;
  const symbol = (p.get("symbol") ?? "").trim().toUpperCase();
  const range = (p.get("range") ?? "1y") as Range;
  if (!isValidSymbol(symbol)) return NextResponse.json({ error: "Invalid ticker." }, { status: 400 });
  if (!Object.hasOwn(RANGES, range)) return NextResponse.json({ error: "Invalid range." }, { status: 400 });
  if (isDemoMode() || isDemoSymbol(symbol)) {
    return NextResponse.json({ symbol, range, demo: true, quote: demoQuote(symbol), points: demoSeries(symbol) });
  }
  try {
    const s = await fetchSeries(symbol, range);
    if (!s || !s.points.length) return NextResponse.json({ error: `No stock found for "${symbol}".` }, { status: 404 });
    return NextResponse.json({ symbol, range, demo: false, ...s }, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=900" } });
  } catch {
    return NextResponse.json({ error: "Price history is unavailable right now. Please try again in a minute." }, { status: 502 });
  }
}
