// Abuse protection shared by every API route: client IP, rate limits, same-origin checks.
// Counters live in memory per server instance, or in Upstash Redis when it is configured
// (see lib/forecaster/cache.ts), which makes the limits hold across all instances.
import "server-only";
import { NextResponse } from "next/server";
import { incr } from "./forecaster/cache";

/**
 * Proxy headers are only trusted where a proxy we control sets them: on Vercel (which overwrites
 * x-real-ip / x-forwarded-for itself) or when TRUST_PROXY=1 is set behind your own proxy.
 * Anywhere else a client could send a fake x-forwarded-for on every request to dodge the limits.
 */
export const trustProxy = () => process.env.VERCEL === "1" || process.env.TRUST_PROXY === "1";

export function clientIp(req: Request): string {
  if (!trustProxy()) return "direct";
  const h = req.headers;
  const ip = (h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",")[0] || "local").trim().slice(0, 64) || "local";
  return bucketIp(ip);
}

/** IPv6 users usually own a whole /64 block: count the block, not each address, so rotating addresses does not help. */
export function bucketIp(ip: string): string {
  if (!ip.includes(":")) return ip;
  const parts = ip.toLowerCase().split("%")[0].split("::");
  const head = parts[0].split(":").filter(Boolean);
  const tail = parts.length > 1 ? parts[1].split(":").filter(Boolean) : [];
  const full = [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill("0"), ...tail];
  return full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":") + "::/64";
}

export interface Limit {
  name: string;
  max: number;
  windowS: number;
}

const localHits = new Map<string, number>();

/** Returns a 429 response when any limit is exceeded, otherwise null. */
export async function rateLimit(req: Request, limits: Limit[], who = clientIp(req)): Promise<NextResponse | null> {
  for (const l of limits) {
    const bucket = Math.floor(Date.now() / 1000 / l.windowS);
    const id = `${l.name}:${who}:${bucket}`;
    // Cheap local count first: a flood from one address is refused here without spending
    // a shared-store (Upstash) command on every request.
    const local = (localHits.get(id) ?? 0) + 1;
    if (localHits.size > 20_000) localHits.clear();
    localHits.set(id, local);
    const n = local > l.max ? local : await incr("rl", id, l.windowS + 5);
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
  const host = (trustProxy() && req.headers.get("x-forwarded-host")) || req.headers.get("host");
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
