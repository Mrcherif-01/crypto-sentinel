// GET /api/track/auto — daily auto-forecast of the featured stocks (Vercel Cron). Needs CRON_SECRET.
// Switch off with AUTO_FORECAST=0.
import { after, NextResponse } from "next/server";
import { requireOwner } from "@/lib/track/auth";
import { autoEnabled, runAutoForecast } from "@/lib/track/auto";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const denied = requireOwner(req);
  if (denied) return denied;
  if (!autoEnabled()) return NextResponse.json({ skipped: "AUTO_FORECAST=0" });
  try {
    const r = await runAutoForecast({ budgetMs: 15_000, onBackground: (job) => after(() => job) });
    return NextResponse.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("auto forecast failed:", (e as Error)?.message);
    return NextResponse.json({ error: "Auto-forecast failed; it will run again tomorrow." }, { status: 500 });
  }
}
