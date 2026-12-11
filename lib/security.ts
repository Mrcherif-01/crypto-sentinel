// Abuse protection shared by every API route: client IP, rate limits, same-origin checks.
// Counters live in memory per server instance, or in Upstash Redis when it is configured
// (see lib/forecaster/cache.ts), which makes the limits hold across all instances.
import "server-only";
import { NextResponse } from "next/server";
import { incr } from "./forecaster/cache";

export function clientIp(req: Request): string {
  const h = req.headers;
  // Vercel sets x-real-ip / x-forwarded-for itself; the first forwarded entry is the client.
  const ip = h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "local";
  return ip.trim().slice(0, 64) || "local";
}

export interface Limit {
  name: string;
  max: number;
  windowS: number;
}

/** Returns a 429 response when any limit is exceeded, otherwise null. */
export async function rateLimit(req: Request, limits: Limit[], who = clientIp(req)): Promise<NextResponse | null> {
  for (const l of limits) {
    const bucket = Math.floor(Date.now() / 1000 / l.windowS);
    const n = await incr("rl", `${l.name}:${who}:${bucket}`, l.windowS + 5);
    if (n > l.max) {
      const retry = l.windowS - (Math.floor(Date.now() / 1000) % l.windowS);
      return NextResponse.json(
        { error: l.windowS >= 3600 ? "Daily limit reached for your connection. Please come back tomorrow." : `Too many requests. Please wait ${retry} seconds.` },
        { status: 429, headers: { "Retry-After": String(retry), "Cache-Control": "no-store" } },
      );
    }
  }
  return null;
}

/**
 * Browsers always send Origin on POST. Refuse POSTs coming from other websites, so nobody can
 * embed our forecast button on their page and spend our AI quota. (Scripts can fake headers;
 * the rate limits are what stop those.)
 */
export function crossSiteRefusal(req: Request): NextResponse | null {
  const origin = req.headers.get("origin");
  if (!origin) return null;
  const host = req.headers.get("x-forwarded-host") || req.headers.get("host");
  try {
    if (host && new URL(origin).host === host) return null;
  } catch {}
  const allowed = (process.env.NEXT_PUBLIC_SITE_URL || "").trim();
  if (allowed && origin === new URL(allowed).origin) return null;
  return NextResponse.json({ error: "Cross-site requests are not allowed." }, { status: 403 });
}

/** Read a JSON body with a hard size cap. */
export async function readJson(req: Request, maxBytes = 8_000): Promise<any> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > maxBytes) throw new BodyError("Request too large.");
  const text = await req.text();
  if (text.length > maxBytes) throw new BodyError("Request too large.");
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new BodyError("Invalid JSON.");
  }
}
export class BodyError extends Error {}
