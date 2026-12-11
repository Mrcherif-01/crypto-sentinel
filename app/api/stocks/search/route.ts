import { NextResponse } from "next/server";
import { searchSymbols } from "@/lib/forecaster/data/yahoo";
import { demoSearch, isDemoMode } from "@/lib/demo-market";
import { rateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const limited = await rateLimit(req, [{ name: "search", max: 40, windowS: 60 }]);
  if (limited) return limited;
  const q = (new URL(req.url).searchParams.get("q") ?? "").replace(/[\u0000-\u001f]/g, "").trim();
  if (!q) return NextResponse.json({ items: [] });
  if (q.length > 40) return NextResponse.json({ error: "Search is limited to 40 characters." }, { status: 400 });
  try {
    const items = isDemoMode() ? demoSearch(q) : await searchSymbols(q);
    return NextResponse.json({ items }, { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } });
  } catch {
    return NextResponse.json({ error: "Search is unavailable right now. You can still type an exact ticker such as AAPL or MC.PA." }, { status: 502 });
  }
}
