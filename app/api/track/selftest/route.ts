// POST /api/track/selftest — owner-only end-to-end test (needs CRON_SECRET). Never touches public stats.
import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/track/auth";
import { selfTest } from "@/lib/track/health";
import { rateLimit } from "@/lib/security";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req: Request) {
  const denied = requireOwner(req);
  if (denied) return denied;
  const limited = await rateLimit(req, [{ name: "selftest", max: 10, windowS: 3600 }]);
  if (limited) return limited;
  return NextResponse.json(await selfTest(), { headers: { "Cache-Control": "no-store" } });
}
