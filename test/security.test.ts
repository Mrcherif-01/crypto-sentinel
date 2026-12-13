// Regression tests for the security review (attacks tried against a local build).
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { bucketIp, clientIp, crossSiteRefusal, rateLimit } from "../lib/security";
import { friendlyError, redactKeys } from "../lib/forecaster/llm";
import { clearMemoryCache } from "../lib/forecaster/cache";
import { clearMemoryKV, kv } from "../lib/track/kv";
import { KEYS, recordForecast } from "../lib/track/record";
import { runAutoForecast } from "../lib/track/auto";
import { selfTest } from "../lib/track/health";
import { requireOwner } from "../lib/track/auth";

const ENV = { ...process.env };
beforeEach(() => {
  process.env = { ...ENV };
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.KV_REST_API_URL;
  delete process.env.GEMINI_API_KEY;
  delete process.env.GROQ_API_KEY;
  delete process.env.DEMO_MODE;
  clearMemoryCache();
  clearMemoryKV();
});
afterEach(() => vi.unstubAllGlobals());

const req = (url: string, headers: Record<string, string> = {}, init: RequestInit = {}) => new Request("http://localhost:3000" + url, { ...init, headers: { host: "localhost:3000", ...headers } });

test("a fake X-Forwarded-For cannot dodge rate limits unless a trusted proxy sets it", async () => {
  delete process.env.TRUST_PROXY;
  delete process.env.VERCEL;
  assert.equal(clientIp(req("/", { "x-forwarded-for": "1.1.1.1" })), "direct");
  let blocked = 0;
  for (let i = 0; i < 8; i++) if (await rateLimit(req("/", { "x-forwarded-for": `10.0.0.${i}` }), [{ name: "t-xff", max: 5, windowS: 60 }])) blocked++;
  assert.equal(blocked, 3);
  process.env.VERCEL = "1";
  assert.equal(clientIp(req("/", { "x-real-ip": "8.8.8.8" })), "8.8.8.8");
});

test("IPv6 addresses are limited per /64 block", () => {
  assert.equal(bucketIp("2001:db8:1:2:aaaa::1"), "2001:db8:1:2::/64");
  assert.equal(bucketIp("2001:db8:1:2:ffff:ffff:ffff:ffff"), "2001:db8:1:2::/64");
  assert.equal(bucketIp("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(bucketIp("9.9.9.9"), "9.9.9.9");
});

test("a spoofed X-Forwarded-Host does not pass the same-origin check", () => {
  delete process.env.TRUST_PROXY;
  delete process.env.VERCEL;
  const r = crossSiteRefusal(req("/api/forecast", { origin: "https://evil.example", "x-forwarded-host": "evil.example" }, { method: "POST" }));
  assert.equal(r?.status, 403);
});

test("provider errors are never echoed raw, and key-shaped text is redacted", () => {
  assert.equal(friendlyError('gemini HTTP 400: {"error":{"message":"API key not valid. Please pass a valid API key."}}'), "key rejected: check the server key");
  assert.equal(friendlyError("weird upstream text with internal/path and stack"), "the AI service returned an error");
  assert.equal(redactKeys("x AIzaSyA1234567890abcdefghijklmno y gsk_abcdefghijklmnop1234 Bearer abcdefghijklmnop"), "x [redacted] y [redacted] [redacted]");
});

test("an unknown ticker does not use up the site-wide daily forecast quota", async () => {
  process.env.GEMINI_API_KEY = "test-key";
  process.env.FORECAST_DAILY_LIMIT = "1";
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ chart: { result: null, error: { code: "Not Found" } } }), { status: 404 })));
  const { POST } = await import("@/app/api/forecast/route");
  for (let i = 0; i < 3; i++) {
    const r = await POST(req("/api/forecast", { "x-real-ip": `5.5.5.${i}` }, { method: "POST", body: JSON.stringify({ symbol: `NOPE${i}`, horizon: 3 }) }));
    assert.equal(r.status, 404);
  }
  const { incr } = await import("../lib/forecaster/cache");
  assert.equal(await incr("fc-global", new Date().toISOString().slice(0, 10), 60), 1); // nothing was counted before
});

const fc = (symbol: string, horizon: number, saved = true) =>
  ({ symbol, horizonMonths: horizon, models: [{}], track: saved ? { saved: true, id: "x", dueDate: "2027-01-01", madeOn: "2026-12-11" } : null }) as any;

test("without durable storage, forecasts are not claimed as saved", async () => {
  delete process.env.TRACK_MEMORY;
  const f = { symbol: "AAPL", name: "Apple", currency: "USD", asOf: "2026-12-10", price: 1, horizonMonths: 3, stableBandPct: 3, direction: "up", confidence: 0.5, consensus: "single", models: [{ model: "gemini:x", direction: "up", confidence: 0.5 }], baseline: { direction: "up" }, demo: false } as any;
  assert.equal(await recordForecast(f), null);
});

test("owner endpoints: no secret, short secret, wrong secret are all refused", () => {
  delete process.env.CRON_SECRET;
  assert.equal(requireOwner(req("/", { authorization: "Bearer x" }))?.status, 503);
  process.env.CRON_SECRET = "short";
  assert.equal(requireOwner(req("/", { authorization: "Bearer short" }))?.status, 503);
  process.env.CRON_SECRET = "a-long-enough-secret-123";
  assert.equal(requireOwner(req("/", {}))?.status, 401);
  assert.equal(requireOwner(req("/", { authorization: "Bearer a-long-enough-secret-12" }))?.status, 401);
  assert.equal(requireOwner(req("/", { authorization: "bearer a-long-enough-secret-123" }))?.status, 401);
  assert.equal(requireOwner(req("/", { authorization: "Bearer a-long-enough-secret-123" })), null);
});

test("auto-forecast: fixed list, shortest horizon first, skips stocks already tracked, respects limits", async () => {
  await kv().set(KEYS.open("AAPL", 1), "{}");
  const calls: string[] = [];
  const r = await runAutoForecast({ now: new Date("2026-12-11T21:30:00Z"), perRun: 4, run: async (s, h) => (calls.push(`${s} h${h}`), fc(s, h)) });
  assert.equal(r.made.length, 4);
  assert.ok(calls.every((c) => c.endsWith("h1")));
  assert.ok(!calls.includes("AAPL h1"));
  assert.equal(r.alreadyTracked, 1);
  assert.equal(r.stoppedBy, "per-run limit");
  process.env.FORECAST_DAILY_LIMIT = "2"; // auto may use at most half of the day's quota
  clearMemoryCache();
  const capped = await runAutoForecast({ now: new Date("2026-12-12T21:30:00Z"), perRun: 4, run: async (s, h) => fc(s, h) });
  assert.equal(capped.made.length, 1);
  assert.equal(capped.stoppedBy, "daily share");
});

test("self-test proves save, prices and scoring work, and stays out of public stats", async () => {
  const now = new Date("2026-12-11T10:00:00Z");
  const r = await selfTest("AAPL", async () => [{ date: "2026-10-27", close: 100 }, { date: "2026-12-01", close: 110 }], now);
  assert.equal(r.ok, true, JSON.stringify(r.steps));
  assert.match(r.steps[2].detail, /10% = UP/);
  assert.equal(await kv().zcard(KEYS.all), 0);
  assert.equal(await kv().zcard(KEYS.scored), 0);
});
