// Tests for the website layer: input validation, abuse protection, data parsing,
// the forecast API end to end (with fake Yahoo, Wikipedia, news and AI services), and safe rendering.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { isValidSymbol, parseQuote, parseSearch } from "@/lib/forecaster/data/yahoo";
import { parseRss, safeUrl } from "@/lib/forecaster/data/company";
import { clearMemoryCache } from "@/lib/forecaster/cache";
import { resetProviderState } from "@/lib/forecaster/llm";
import { crossSiteRefusal, rateLimit } from "@/lib/security";
import { forecastSymbol } from "@/lib/forecaster/pipeline";
import ForecastCard from "@/components/ForecastCard";

vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => unknown) => void fn() }));

const ENV = { ...process.env };
beforeEach(() => {
  clearMemoryCache();
  resetProviderState();
  process.env = { ...ENV };
  delete process.env.GEMINI_API_KEY;
  delete process.env.GROQ_API_KEY;
  delete process.env.DEMO_MODE;
  delete process.env.UPSTASH_REDIS_REST_URL;
});
afterEach(() => vi.unstubAllGlobals());

const req = (url: string, init: RequestInit & { ip?: string } = {}) => {
  const h = new Headers(init.headers);
  h.set("x-real-ip", init.ip ?? "1.2.3.4");
  h.set("host", "localhost:3000");
  return new Request("http://localhost:3000" + url, { ...init, headers: h });
};

// ------------------------------------------------------------------ validation

test("ticker validation accepts real worldwide tickers and refuses everything else", () => {
  for (const ok of ["AAPL", "MC.PA", "7203.T", "BRK-B", "^GSPC", "BTC-USD", "EURUSD=X", "NOVO-B.CO", "005930.KS", "DEMO-A"]) assert.ok(isValidSymbol(ok), ok);
  for (const bad of ["", "../etc", "a/b", "<script>", "A B", "X".repeat(21), "A..B", "http://x", ".PA", "AAPL\n", 42, null]) assert.ok(!isValidSymbol(bad), String(bad));
});

test("search results keep stocks, ETFs, indexes and crypto, and drop junk", () => {
  const hits = parseSearch({
    quotes: [
      { symbol: "AAPL", quoteType: "EQUITY", longname: "Apple Inc.", exchDisp: "NASDAQ" },
      { symbol: "AAPL.MX", quoteType: "EQUITY", shortname: "APPLE INC", exchDisp: "Mexico" },
      { symbol: "SPY", quoteType: "ETF", shortname: "SPDR S&P 500" },
      { symbol: "AAPL250117C00100000", quoteType: "OPTION" },
      { symbol: "<img onerror=1>", quoteType: "EQUITY" },
      { quoteType: "EQUITY" },
    ],
  });
  assert.deepEqual(hits.map((h) => h.symbol), ["AAPL", "AAPL.MX", "SPY"]);
  assert.equal(hits[0].name, "Apple Inc.");
});

function chartResponse(closes: number[], opts: { startDay?: string; marketTimeDay?: string; name?: string; currency?: string } = {}) {
  const start = Date.parse((opts.startDay ?? "2026-11-01") + "T14:30:00Z") / 1000;
  const timestamp = closes.map((_, i) => start + i * 86400);
  const last = timestamp.at(-1)!;
  return {
    meta: {
      longName: opts.name ?? "Acme Corp",
      currency: opts.currency ?? "USD",
      fullExchangeName: "NasdaqGS",
      regularMarketPrice: closes.at(-1),
      regularMarketTime: opts.marketTimeDay ? Date.parse(opts.marketTimeDay + "T20:00:00Z") / 1000 : last,
      firstTradeDate: 345479400,
    },
    timestamp,
    indicators: { quote: [{ close: closes, high: closes.map((c) => c * 1.01), low: closes.map((c) => c * 0.99), volume: closes.map(() => 1e6) }], adjclose: [{ adjclose: closes }] },
  };
}

test("quote change is measured against the previous session close", () => {
  const r = chartResponse([100, 102, 99, 110]);
  const q = parseQuote("ACME", r)!;
  assert.equal(q.price, 110);
  assert.equal(q.changePct, 11.11); // 110 vs 99, the session before today's bar
  assert.equal(q.name, "Acme Corp");
  assert.deepEqual(q.spark, [100, 102, 99, 110]);
  // Market time newer than the last daily bar (bar not yet published): compare with the last bar.
  const r2 = chartResponse([100, 102, 99, 110], { marketTimeDay: "2026-12-30" });
  r2.meta.regularMarketPrice = 121;
  assert.equal(parseQuote("ACME", r2)!.changePct, 10);
  assert.equal(parseQuote("X", { meta: {}, timestamp: [], indicators: { quote: [{}] } }), null);
});

test("news links: only http(s) reach the page", () => {
  const xml = `<rss><item><title>A</title><link>javascript:alert(1)</link><pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate></item><item><title>B</title><link>https://news.example/a?x=1&amp;y=2</link><pubDate>bad</pubDate></item></rss>`;
  const items = parseRss(xml);
  assert.equal(items[0].link, "");
  assert.equal(items[1].link, "https://news.example/a?x=1&y=2");
  assert.equal(items[1].date, "");
  assert.equal(safeUrl("data:text/html,hi"), "");
});

// ------------------------------------------------------------------ abuse protection

test("rate limit: per visitor, per window", async () => {
  const lim = [{ name: "t", max: 3, windowS: 60 }];
  for (let i = 0; i < 3; i++) assert.equal(await rateLimit(req("/x"), lim), null);
  const blocked = await rateLimit(req("/x"), lim);
  assert.equal(blocked?.status, 429);
  assert.ok(Number(blocked?.headers.get("retry-after")) > 0);
  assert.equal(await rateLimit(req("/x", { ip: "5.6.7.8" }), lim), null); // someone else is not blocked
});

test("cross-site POSTs are refused, same-site and non-browser ones pass to the rate limiter", () => {
  assert.equal(crossSiteRefusal(req("/api/forecast", { method: "POST", headers: { origin: "http://localhost:3000" } })), null);
  assert.equal(crossSiteRefusal(req("/api/forecast", { method: "POST" })), null);
  assert.equal(crossSiteRefusal(req("/api/forecast", { method: "POST", headers: { origin: "https://evil.example" } }))?.status, 403);
  assert.equal(crossSiteRefusal(req("/api/forecast", { method: "POST", headers: { origin: "not a url" } }))?.status, 403);
});

// ------------------------------------------------------------------ forecast API

async function readStream(res: Response) {
  const text = await res.text();
  return text.trim().split("\n").map((l) => JSON.parse(l));
}

test("forecast API: refuses bad input before doing any work", async () => {
  const { POST } = await import("@/app/api/forecast/route");
  const bad = await POST(req("/api/forecast", { method: "POST", body: JSON.stringify({ symbol: "../../x" }) }));
  assert.equal(bad.status, 400);
  const h = await POST(req("/api/forecast", { method: "POST", body: JSON.stringify({ symbol: "AAPL", horizon: 7 }) }));
  assert.equal(h.status, 400);
});

test("forecast API: with no AI key it says so plainly (no crash, no secrets)", async () => {
  const fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
  const { POST } = await import("@/app/api/forecast/route");
  const res = await POST(req("/api/forecast", { method: "POST", body: JSON.stringify({ symbol: "AAPL", horizon: 3 }) }));
  const events = await readStream(res);
  assert.equal(events.at(-1).type, "error");
  assert.match(events.at(-1).message, /not configured/);
  assert.equal(fetchSpy.mock.calls.length, 0); // nothing fetched, no quota spent
});

test("forecast API: demo stream sends progress, then one forecast", async () => {
  process.env.DEMO_MODE = "1";
  const { POST } = await import("@/app/api/forecast/route");
  const res = await POST(req("/api/forecast", { method: "POST", body: JSON.stringify({ symbol: "aapl", horizon: 6 }) }));
  assert.equal(res.headers.get("content-type"), "application/x-ndjson; charset=utf-8");
  const events = await readStream(res);
  assert.deepEqual(events.filter((e) => e.type === "step").map((e) => e.step), ["prices", "company", "history", "ais", "writeup"]);
  assert.equal(events.filter((e) => e.type === "ai").length, 2);
  const done = events.at(-1);
  assert.equal(done.type, "done");
  assert.equal(done.forecast.symbol, "AAPL");
  assert.equal(done.forecast.horizonMonths, 6);
  assert.ok(done.forecast.demo);
});

/** Fake internet: Yahoo, Wikipedia, Wikidata, Google News, Gemini and Groq. Records every call. */
function fakeInternet(opts: { geminiFails?: boolean } = {}) {
  const calls: string[] = [];
  const keys: string[] = [];
  const daily = Array.from({ length: 504 }, (_, i) => 100 * Math.exp(i * 0.0008 + Math.sin(i / 9) * 0.02));
  const monthly = Array.from({ length: 240 }, (_, i) => 5 * Math.exp(i * 0.013));
  const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
  const fetchFake = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    calls.push(url.split("?")[0]);
    const auth = new Headers(init?.headers).get("authorization");
    if (auth) keys.push(auth);
    if (url.includes("finance.yahoo.com/v8/finance/chart/")) {
      const isMonthly = url.includes("interval=1mo");
      return json({ chart: { result: [chartResponse(isMonthly ? monthly : daily, { startDay: isMonthly ? "2006-01-01" : "2024-12-01" })] } });
    }
    if (url.includes("wikipedia.org/w/api.php") && url.includes("list=search")) return json({ query: { search: [{ title: "Acme Corp" }] } });
    if (url.includes("wikipedia.org/w/api.php")) return json({ query: { pages: { 1: { extract: "Acme Corp was founded in 1976. It makes rockets.\n\nIn 2001 it listed on Nasdaq.", pageprops: { wikibase_item: "Q1" } } } } });
    if (url.includes("wikidata.org")) return json({ entities: { Q1: { claims: {} } } });
    if (url.includes("news.google.com")) return new Response(`<rss><item><title>Acme raises 2027 guidance</title><link>https://news.example/acme</link><pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate></item></rss>`);
    if (url.includes("/chat/completions")) {
      const isGemini = url.includes("generativelanguage");
      if (isGemini && opts.geminiFails) return json({ error: { message: "API key not valid" } }, 401);
      const body = JSON.parse(String(init?.body));
      const prompt: string = body.messages.map((m: { content: string }) => m.content).join("\n");
      if (prompt.includes("ANALYST VIEWS")) {
        const rsi = prompt.match(/RSI\(14\) ([\d.]+)/)?.[1];
        return json({ choices: [{ message: { content: JSON.stringify({ plain: "The AIs expect Acme shares to rise.", trader: `RSI ${rsi}, uptrend.` }) } }] });
      }
      if (!prompt.includes("Reply with JSON only")) return json({ choices: [{ message: { content: "1976 - founded\n2001 - listed" } }] });
      const rsi = prompt.match(/RSI\(14\) ([\d.]+)/)?.[1];
      const ans = {
        direction: "up",
        confidence: isGemini ? 0.9 : 0.55, // 0.9 must be capped to 0.75
        expected_move_pct: [2, 9],
        headline: "Steady uptrend <b>bold</b>",
        reasons: [
          { point: "Momentum is positive", evidence: `RSI(14) ${rsi}` },
          { point: "Invented earnings jump", evidence: "EPS grew 987.65% last quarter" },
          { point: "Guidance raised", evidence: "Acme raises 2027 guidance" },
        ],
        bull_case: "New highs.",
        bear_case: "Market sell-off.",
        catalysts: ["Q4 results"],
        support: 100,
        resistance: 140,
        invalidation: "Close below the 200-day average",
      };
      return json({ choices: [{ message: { content: JSON.stringify(ans) } }] });
    }
    return json({ error: "unexpected " + url }, 500);
  });
  vi.stubGlobal("fetch", fetchFake);
  return { calls, keys, fetchFake };
}

test("live path end to end: real-shaped data in, checked forecast out, keys only sent to the AI hosts", async () => {
  process.env.GEMINI_API_KEY = "gem-secret";
  process.env.GROQ_API_KEY = "groq-secret";
  const net = fakeInternet();
  const events: string[] = [];
  const f = await forecastSymbol("ACME", { horizon: 3, onEvent: (e) => events.push(e.type) });
  assert.equal(f.name, "Acme Corp");
  assert.equal(f.direction, "up");
  assert.equal(f.consensus, "all");
  assert.equal(f.answered, 2);
  assert.ok(f.models.every((m) => m.confidence <= 0.75));
  const all = f.models.flatMap((m) => m.reasons);
  assert.equal(all.find((r) => r.point === "Momentum is positive")?.grounding, "verified");
  assert.equal(all.find((r) => r.point === "Invented earnings jump")?.grounding, "unverified");
  // Every price shown comes from the data we fetched, not from the AI.
  assert.equal(f.price, Math.round(100 * Math.exp(503 * 0.0008 + Math.sin(503 / 9) * 0.02) * 100) / 100);
  assert.ok(f.synthesis?.trader.startsWith("RSI "));
  assert.ok(f.headlines?.[0].link.startsWith("https://news.example"));
  // Keys went only to the two AI hosts.
  const aiCalls = net.fetchFake.mock.calls.filter(([u]) => String(u).includes("/chat/completions")).length;
  assert.equal(net.keys.length, aiCalls);
  assert.ok(net.keys.every((k) => k === "Bearer gem-secret" || k === "Bearer groq-secret"));
  assert.ok(!JSON.stringify(f).includes("secret"));
  assert.ok(events.includes("ai"));

  // Same stock again today: instant, from the saved forecast, zero new calls.
  const before = net.fetchFake.mock.calls.length;
  const again = await forecastSymbol("ACME", { horizon: 3 });
  assert.equal(again.cached, true);
  assert.equal(net.fetchFake.mock.calls.length, before);
});

test("one AI with a bad key: the other still answers, and the error shown is short and key-free", async () => {
  process.env.GEMINI_API_KEY = "bad-key-123";
  process.env.GROQ_API_KEY = "groq-secret";
  fakeInternet({ geminiFails: true });
  const f = await forecastSymbol("ACME", { horizon: 3 });
  assert.equal(f.answered, 1);
  assert.equal(f.consensus, "single");
  assert.equal(f.failures.length, 1);
  assert.equal(f.failures[0].error, "key rejected: check the server key");
  assert.ok(!("detail" in f.failures[0]));
  assert.ok(!JSON.stringify(f).includes("bad-key-123"));
});

// ------------------------------------------------------------------ rendering

test("forecast card: AI text is shown as text, never as HTML; bad links are dropped; invented claims hidden", async () => {
  process.env.GEMINI_API_KEY = "k1";
  process.env.GROQ_API_KEY = "k2";
  fakeInternet();
  const f = await forecastSymbol("ACME", { horizon: 3 });
  f.name = '<script>alert("x")</script>Acme';
  f.models[0].reasons.unshift({ point: "<img src=x onerror=alert(1)>", evidence: "RSI(14) 1", grounding: "qualitative" });
  f.headlines = [{ title: "<b>t</b>", date: "2026-12-01", link: "javascript:alert(1)" }];
  const html = renderToStaticMarkup(<ForecastCard f={f} />);
  assert.ok(!html.includes("<script>alert"));
  assert.ok(!html.includes("<img src=x"));
  assert.ok(!html.includes("<b>bold</b>"));
  assert.ok(!html.includes("javascript:"));
  assert.match(html, /hidden because/);
  assert.match(html, /not financial advice/i);
  assert.match(html, /▲ UP/);
});
