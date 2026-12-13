// The daily jobs and the owner tools are protected by one secret, CRON_SECRET.
// Vercel Cron sends it as "Authorization: Bearer <CRON_SECRET>" automatically.
import "server-only";
import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";

export const MIN_SECRET = 16;

/** null when allowed, otherwise the response to send. */
export function requireOwner(req: Request): NextResponse | null {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || secret.length < MIN_SECRET) return NextResponse.json({ error: `Not configured: set CRON_SECRET (${MIN_SECRET}+ characters) in the environment variables.` }, { status: 503 });
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  if (got.length === want.length && timingSafeEqual(got, want)) return null;
  return NextResponse.json({ error: "Unauthorized." }, { status: 401, headers: { "Cache-Control": "no-store" } });
}
