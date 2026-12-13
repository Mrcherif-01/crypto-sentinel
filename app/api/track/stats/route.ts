// GET /api/track/stats — the public track record numbers (read only, no visitor input).
import { NextResponse } from "next/server";
import { publicStats } from "@/lib/track/public";
import { rateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const limited = await rateLimit(req, [{ name: "track-stats", max: 60, windowS: 60 }]);
  if (limited) return limited;
  try {
    const s = await publicStats();
    const full = new URL(req.url).searchParams.get("full") === "1";
    return NextResponse.json(full ? s : { ...s, recent: s.recent.slice(0, 10) }, {
      headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" },
    });
  } catch {
    return NextResponse.json({ error: "Track record unavailable right now." }, { status: 503 });
  }
}
