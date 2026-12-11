// GET /api/track/health — owner-only status of the track record (needs CRON_SECRET).
import { NextResponse } from "next/server";
import { requireOwner } from "@/lib/track/auth";
import { health } from "@/lib/track/health";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const denied = requireOwner(req);
  if (denied) return denied;
  return NextResponse.json(await health(), { headers: { "Cache-Control": "no-store" } });
}
