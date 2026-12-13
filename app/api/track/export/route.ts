// GET /api/track/export — every scored forecast as CSV, wins and losses, so anyone can check the maths.
import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/demo-market";
import { demoRecords } from "@/lib/track/demo";
import { kv } from "@/lib/track/kv";
import { toCsv } from "@/lib/track/csv";
import { KEYS, readRecords } from "@/lib/track/record";
import { rateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req: Request) {
  const limited = await rateLimit(req, [{ name: "track-export", max: 10, windowS: 3600 }]);
  if (limited) return limited;
  try {
    const recs = isDemoMode() ? demoRecords() : await readRecords(await kv().zrevrange(KEYS.scored, 0, 49_999));
    const csv = (isDemoMode() ? "# DEMO DATA - made up, not real results\n" : "") + toCsv(recs);
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="track-record${isDemoMode() ? "-DEMO" : ""}.csv"`,
        "Cache-Control": "public, s-maxage=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Export unavailable right now." }, { status: 503 });
  }
}
