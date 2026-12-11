// GET /api/track/score — the daily scoring job (Vercel Cron, see vercel.json). Needs CRON_SECRET.
import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/track/auth";
import { clearStatsMemo } from "@/lib/track/public";
import { runScoring } from "@/lib/track/score";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const denied = requireOwner(req);
  if (denied) return denied;
  try {
    const r = await runScoring({ budgetMs: 35_000 });
    clearStatsMemo();
    return NextResponse.json(
      { checked: r.checked, scored: r.scored, waiting: r.waiting, voided: r.voided, errors: r.errors, totalScored: r.stats.scored, pending: r.stats.pending },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.error("track scoring failed:", (e as Error)?.message);
    return NextResponse.json({ error: "Scoring failed; it will run again tomorrow." }, { status: 500 });
  }
}
