import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "vitest";
import { chunkText } from "../lib/forecaster/condense";
import { parseRss } from "../lib/forecaster/data/company";
import { parseChart } from "../lib/forecaster/data/yahoo";
import { demoPrices } from "../lib/forecaster/demo";
import { computeFeatures, featuresToText } from "../lib/forecaster/features";
import { combine, validateView } from "../lib/forecaster/forecast";
import { providerLLM } from "../lib/forecaster/llm";
import { forecastSymbol } from "../lib/forecaster/pipeline";
import { noAnswer, reasons, verdict } from "../lib/forecaster/present";

test("features compress 25 years into one row per year", () => {
  const h = demoPrices();
  const f = computeFeatures(h, 3);
  assert.equal(f.years.length, 26); // Dec 2001 .. 2026
  assert.ok(f.stableBandPct >= 2);
  assert.ok(["up", "down", "stable"].includes(f.baseline.direction));
  const txt = featuresToText(h, f);
  assert.ok(txt.length / 4 < 1200, `price text too long: ${txt.length / 4} tokens`);
});

test("chunkText keeps every character and respects the size", () => {
  const text = Array.from({ length: 300 }, (_, i) => `Paragraph ${i} `.repeat(20)).join("\n\n");
  const chunks = chunkText(text, 5000);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((c) => c.length <= 5000));
  assert.equal(chunks.join("").replace(/\s/g, "").length, text.replace(/\s/g, "").length);
});

test("validateView normalises and caps model answers", () => {
  const v = validateView("m", { direction: "UP", confidence: 92, expected_move_pct: [8, -1], drivers: ["a"], risks: [] });
  assert.equal(v.direction, "up");
  assert.equal(v.confidence, 0.75); // 92 -> 0.92 -> capped
  assert.deepEqual(v.expectedMovePct, [-1, 8]);
  assert.throws(() => validateView("m", { direction: "moon", confidence: 0.5 }));
});

test("combine: majority by confidence, shrunk by disagreement", () => {
  const mk = (direction: any, confidence: number) => ({ model: "x", direction, confidence, expectedMovePct: [0, 0] as [number, number], summary: "", drivers: [], risks: [] }) as any;
  const c = combine([mk("up", 0.6), mk("up", 0.5), mk("down", 0.7)]);
  assert.equal(c.direction, "up");
  assert.equal(c.agreement, "2/3 models");
  assert.equal(c.confidence, 0.37);
  assert.equal(combine([]).direction, "stable");
});

test("parseChart reads Yahoo's shape and applies the adjustment factor", () => {
  const { bars } = parseChart({
    timestamp: [946684800, 949363200],
    indicators: { quote: [{ close: [10, 20], high: [11, 22], low: [9, null], volume: [1, 2] }], adjclose: [{ adjclose: [5, 10] }] },
  });
  assert.equal(bars.length, 2);
  assert.equal(bars[0].close, 5);
  assert.equal(bars[0].high, 5.5);
  assert.equal(bars[1].low, 10);
});

test("parseRss reads Google News items", () => {
  const xml = `<rss><channel><item><title>ACME raises guidance &amp; more</title><link>https://x</link><pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate></item></channel></rss>`;
  assert.deepEqual(parseRss(xml), [{ title: "ACME raises guidance & more", date: "2026-12-01", link: "https://x/" }]);
});

test("provider client speaks OpenAI format and retries a 429", async () => {
  let calls = 0;
  let seen: any;
  const srv = createServer((req, res) => {
    let body = "";
    req.on("data", (d) => (body += d));
    req.on("end", () => {
      calls++;
      seen = { auth: req.headers.authorization, body: JSON.parse(body), url: req.url };
      if (calls === 1) {
        res.writeHead(429, { "retry-after": "0.01" }).end("slow down");
        return;
      }
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ choices: [{ message: { content: '{"direction":"down","confidence":0.3}' } }] }));
    });
  });
  await new Promise<void>((r) => srv.listen(0, r));
  const port = (srv.address() as any).port;
  process.env.TEST_KEY = "k123";
  const llm = providerLLM({ id: "t", label: "t", baseUrl: `http://127.0.0.1:${port}/v1`, keyEnv: "TEST_KEY", model: "m1", freeTier: "", bigContext: false });
  const out = await llm.chat([{ role: "user", content: "hi" }], { json: true });
  srv.close();
  assert.equal(calls, 2);
  assert.equal(seen.url, "/v1/chat/completions");
  assert.equal(seen.auth, "Bearer k123");
  assert.equal(seen.body.model, "m1");
  assert.deepEqual(seen.body.response_format, { type: "json_object" });
  assert.match(out, /down/);
});

test("full demo pipeline runs offline end to end", async () => {
  const f = await forecastSymbol("DEMO-A", { horizon: 3, demo: true });
  assert.equal(f.models.length, 2); // Gemini + Groq
  assert.ok(f.demo);
  assert.equal(f.direction, "up");
  assert.ok(f.confidence <= 0.75);
  assert.ok(f.models.every((m) => m.confidence <= 0.75));
  assert.match(f.disclaimer, /not financial advice/i);
  assert.match(f.disclaimer, /your own responsibility/);
});

test("report leads with a plain verdict", async () => {
  const f = await forecastSymbol("DEMO-B", { horizon: 3, demo: true });
  assert.equal(f.direction, "down");
  assert.match(verdict(f), /likely to go DOWN over the next 3 months/);
  assert.equal(reasons(f).length, 3);
});

// ---- v0.2.1: the failures seen on the first live run (Gemini empty/no JSON, Groq 400 "Failed to validate JSON")
import { askModels, combine as combine2 } from "../lib/forecaster/forecast";
import { extractJson } from "../lib/forecaster/llm";

function fakeServer(handler: (body: any, n: number) => [number, any]) {
  let n = 0;
  const bodies: any[] = [];
  const srv = createServer((req, res) => {
    let b = "";
    req.on("data", (d) => (b += d));
    req.on("end", () => {
      const body = JSON.parse(b);
      bodies.push(body);
      const [status, payload] = handler(body, ++n);
      res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(payload));
    });
  });
  return new Promise<{ url: string; bodies: any[]; close: () => void }>((r) =>
    srv.listen(0, () => r({ url: `http://127.0.0.1:${(srv.address() as any).port}/v1`, bodies, close: () => srv.close() })),
  );
}
const answer = (content: string | null, finish = "stop") => ({ choices: [{ message: { content }, finish_reason: finish }] });
const GOOD = '{"direction":"up","confidence":0.5,"expected_move_pct":[1,6],"summary":"ok","drivers":["d"],"risks":["r"]}';

test("Groq-style 400 in JSON mode falls back to plain text without extras", async () => {
  const s = await fakeServer((body) =>
    body.response_format ? [400, { error: { message: "Failed to validate JSON", code: "json_validate_failed" } }] : [200, answer("Sure! " + GOOD)],
  );
  process.env.T2 = "k";
  const llm = providerLLM({ id: "groq", label: "", baseUrl: s.url, keyEnv: "T2", model: "m", freeTier: "", bigContext: false, extra: { reasoning_effort: "low" } });
  const f = await askModels([llm], "p");
  s.close();
  assert.equal(f.models.length, 1);
  assert.equal(f.models[0].direction, "up");
  assert.equal(s.bodies[0].reasoning_effort, "low");
  assert.equal(s.bodies[1].reasoning_effort, undefined);
  assert.equal(s.bodies[1].response_format, undefined);
});

test("Gemini-style empty answer (out of tokens) gets one simpler retry", async () => {
  const s = await fakeServer((_b, n) => (n === 1 ? [200, answer("", "length")] : [200, answer("<think>hmm</think>```json\n" + GOOD + "\n```")]));
  process.env.T3 = "k";
  const llm = providerLLM({ id: "gemini", label: "", baseUrl: s.url, keyEnv: "T3", model: "m", freeTier: "", bigContext: true });
  const f = await askModels([llm], "p");
  s.close();
  assert.equal(f.models.length, 1);
  assert.ok(s.bodies[0].max_tokens >= 4000);
});

test("when no AI answers, the report says so and shows the errors", async () => {
  const s = await fakeServer(() => [400, { error: { message: "model not found" } }]);
  process.env.T4 = "k";
  const llm = providerLLM({ id: "gem4", label: "", baseUrl: s.url, keyEnv: "T4", model: "m", freeTier: "", bigContext: true });
  const r = await askModels([llm], "p");
  s.close();
  const f = { ...(await forecastSymbol("DEMO-A", { horizon: 3, demo: true })), name: "Xco", models: r.models, failures: r.failures, ...combine2(r.models) };
  assert.ok(noAnswer(f));
  assert.match(f.failures[0].error, /model not available/);
});

test("extractJson skips prose and unrelated braces", () => {
  assert.equal((extractJson('Here {not json} and {"a":1} then ' + GOOD + " bye") as any).direction, "up");
  assert.throws(() => extractJson("I cannot predict stocks."));
});

test("returns are computed by date even with quarterly bars", () => {
  const h = demoPrices();
  const quarterly = { ...h, monthly: h.monthly.filter((_, i) => i % 3 === 0), daily: [] };
  const f = computeFeatures(quarterly, 3);
  const g = computeFeatures({ ...h, daily: [] }, 3);
  assert.ok(Math.abs((f.ret["5y"] ?? 0) - (g.ret["5y"] ?? 0)) < 15, `${f.ret["5y"]} vs ${g.ret["5y"]}`);
});

// ---- v0.2.2: Gemini "exceeded your current quota" on the first model
import { condenseHistory } from "../lib/forecaster/condense";

test("daily-quota 429 switches to the next model of the same provider", async () => {
  const s = await fakeServer((body) =>
    body.model === "flash" ? [429, [{ error: { code: 429, message: "You exceeded your current quota. Quota: GenerateRequestsPerDayPerProjectPerModel-FreeTier" } }]] : [200, answer(GOOD)],
  );
  process.env.T5 = "k";
  const llm = providerLLM({ id: "gem5", label: "", baseUrl: s.url, keyEnv: "T5", model: "flash,flash-lite", freeTier: "", bigContext: true });
  const out = await llm.chat([{ role: "user", content: "x" }]);
  const again = await llm.chat([{ role: "user", content: "y" }]);
  s.close();
  assert.match(out + again, /direction/);
  assert.deepEqual(s.bodies.map((b) => b.model), ["flash", "flash-lite", "flash-lite"]); // exhausted model skipped next time
});

test("big-context condensing uses one call for a whole article", async () => {
  const s = await fakeServer(() => [200, answer("1976 - founded")]);
  process.env.T6 = "k";
  const llm = providerLLM({ id: "g", label: "", baseUrl: s.url, keyEnv: "T6", model: "m", freeTier: "", bigContext: true });
  const text = "History paragraph. ".repeat(4000); // ~76k chars, like Apple's article
  const t = await condenseHistory([{ llm, chunkChars: 400_000 }], text, "ONE");
  s.close();
  assert.equal(t, "1976 - founded");
  assert.equal(s.bodies.length, 1);
});

// ---- v0.3: trader numbers, evidence check, charts, backtest, journal
import { backtestRules } from "../lib/forecaster/backtest";
import { lifetimeChart, priceChart } from "../lib/forecaster/chart";
import { makeChecker } from "../lib/forecaster/grounding";
import { computeIndicators, rsi, sma } from "../lib/forecaster/indicators";

test("indicators: SMA and RSI match hand-computed values", () => {
  assert.equal(sma([1, 2, 3, 4], 2), 3.5);
  assert.equal(rsi([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]), 100);
  const flatDown = Array.from({ length: 30 }, (_, i) => 100 - i);
  assert.equal(rsi(flatDown), 0);
  const ind = computeIndicators(demoPrices("DEMO-A").daily, "EUR");
  assert.ok(ind.sma200 != null && ind.rsi14 != null);
  assert.ok(ind.facts.some((f) => f.includes("52-week range")));
});

test("evidence check: real numbers pass, invented ones are flagged", () => {
  const check = makeChecker("RSI(14) 56.4. 50-day average 229.44, 200-day average 208.46. Volatility 15.4%.");
  assert.equal(check("RSI(14) 56.4"), "verified");
  assert.equal(check("50-day 229.4 above 200-day 208.5"), "verified"); // rounding is fine
  assert.equal(check("Revenue grew 37% last quarter"), "unverified"); // 37 isn't in the data
  assert.equal(check("Strong brand"), "qualitative");
});

test("unverified reasons never reach the headline reasons", async () => {
  const f = await forecastSymbol("DEMO-A", { horizon: 3, demo: true });
  f.models[0].reasons.unshift({ point: "Earnings will double", evidence: "EPS up 123.45%", grounding: "unverified" });
  assert.ok(!reasons(f, 5).includes("Earnings will double"));
});

test("charts are valid SVG with the forecast zone", async () => {
  const f = await forecastSymbol("DEMO-B", { horizon: 3, demo: true });
  const svg = priceChart({ daily: f.chart.daily, horizonMonths: 3, expectedMovePct: [-8, 1], annualVolPct: 20, support: 100, resistance: 130, color: "#e5484d", currency: "EUR" });
  assert.match(svg, /^<svg[\s\S]*<\/svg>/);
  assert.match(svg, /next 3 months/);
  assert.ok(!/NaN|undefined/.test(svg));
  assert.ok(!/NaN|undefined/.test(lifetimeChart(f.chart.monthly, "#000")));
});

test("backtest has no look-ahead and 'always up' matches the up share", () => {
  const b = backtestRules(demoPrices("DEMO-A").monthly, 3, 3)!;
  assert.ok(b.periods > 200);
  const always = b.rules.find((r) => r.rule === "Always up")!;
  assert.equal(always.hitRatePct, b.actualMix.up);
});



// ---- v0.3.1: dead providers from the first real multi-AI run
import { friendlyError } from "../lib/forecaster/llm";

test("a 402 'subscription' provider is skipped after one try, with a short reason", async () => {
  const s = await fakeServer(() => [402, { object: "error", message: "You need a subscription to access this API.", type: "billing_no_api_budget_configured" }]);
  process.env.T7 = "k";
  const llm = providerLLM({ id: "mistralx", label: "Mistral", baseUrl: s.url, keyEnv: "T7", model: "m", freeTier: "", bigContext: true });
  const a = await askModels([llm], "p");
  const b = await askModels([llm], "p");
  s.close();
  assert.equal(s.bodies.length, 1); // no retry, and skipped on the next stock
  assert.equal(a.failures[0].error, "free plan not activated on this account");
  assert.equal(b.failures[0].error, "free plan not activated on this account");
});

test("a service that answers plain 'OK' gives a clear error instead of a JSON crash", async () => {
  const srv = createServer((_q, res) => res.writeHead(200).end("OK\n"));
  await new Promise<void>((r) => srv.listen(0, r));
  process.env.T8 = "k";
  const llm = providerLLM({ id: "ghx", label: "", baseUrl: `http://127.0.0.1:${(srv.address() as any).port}`, keyEnv: "T8", model: "m", freeTier: "", bigContext: false });
  const r = await askModels([llm], "p");
  srv.close();
  assert.equal(r.failures[0].error, "service address changed or service closed");
});

test("friendlyError keeps messages short", () => {
  assert.equal(friendlyError('openrouter HTTP 404: {"error":{"message":"This model is unavailable for free."}}'), "model not available right now");
  assert.equal(friendlyError("gemini/x out of quota: ..."), "free quota used up for now: try again later or tomorrow");
});

// ---- v0.3.2: honest wording when the AIs disagree
import { badgeText, verdict as verdict2, answeredText } from "../lib/forecaster/present";

test("1 UP vs 1 STABLE reads as split / leaning, not a flat 'likely UP'", async () => {
  const mk = (direction: any, confidence: number) => ({ model: "x", direction, confidence, expectedMovePct: [0, 5] as [number, number], headline: "", reasons: [], bullCase: "", bearCase: "", catalysts: [], support: null, resistance: null, invalidation: "" });
  const c = combine([mk("stable", 0.45), mk("up", 0.58)]);
  assert.equal(c.consensus, "split");
  const f = { ...(await forecastSymbol("DEMO-A", { horizon: 3, demo: true })), ...c, name: "Apple Inc.", answered: 2, asked: 4 };
  assert.match(verdict2(f), /AIs are split, leaning to go UP/);
  assert.equal(badgeText(f), "LEANING UP");
  assert.equal(answeredText(f), "2 of 4 AIs answered, 1 of them say UP");
  assert.equal(combine([mk("up", 0.5), mk("up", 0.6)]).consensus, "all");
  assert.equal(combine([mk("up", 0.5)]).consensus, "single");
  assert.equal(combine([mk("up", 0.5), mk("up", 0.6), mk("down", 0.4)]).consensus, "majority");
});

test("a thinking model that runs out of tokens gets one retry with a bigger budget", async () => {
  const s = await fakeServer((body) => (body.max_tokens < 10000 ? [200, answer("", "length")] : [200, answer(GOOD)]));
  process.env.T9 = "k";
  const llm = providerLLM({ id: "or9", label: "", baseUrl: s.url, keyEnv: "T9", model: "m", freeTier: "", bigContext: false, maxTokens: 6000 });
  const r = await askModels([llm], "p");
  s.close();
  assert.equal(r.models.length, 1);
  assert.equal(s.bodies[1].max_tokens, 12000);
});

test("if a model still runs out of room, the next model of the same provider answers", async () => {
  const s = await fakeServer((body) => (body.model === "thinker" ? [200, answer("", "length")] : [200, answer(GOOD)]));
  process.env.T10 = "k";
  const llm = providerLLM({ id: "or10", label: "", baseUrl: s.url, keyEnv: "T10", model: "thinker,plain", freeTier: "", bigContext: false });
  const r = await askModels([llm], "p");
  const r2 = await askModels([llm], "p");
  s.close();
  assert.equal(r.models.length, 1);
  assert.equal(r2.models.length, 1);
  assert.equal(s.bodies.filter((b) => b.model === "thinker").length, 4); // tried again next time (not blacklisted)
});

// ---- v0.4: speed. A slow or "thinking" provider can never hold the forecast hostage.
test("a slow AI is dropped at the time limit; the fast one still answers", async () => {
  const slow = await fakeServer(() => [200, answer(GOOD)]);
  // wrap: delay every reply of the slow server by 5s
  const srv = createServer((req, res) => {
    let b = "";
    req.on("data", (d) => (b += d));
    req.on("end", () => setTimeout(() => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(answer(GOOD))), 5000).unref());
  });
  await new Promise<void>((r) => srv.listen(0, r));
  process.env.T11 = "k";
  const fast = providerLLM({ id: "fast11", label: "", baseUrl: slow.url, keyEnv: "T11", model: "m", freeTier: "", bigContext: false });
  const lazy = providerLLM({ id: "slow11", label: "", baseUrl: `http://127.0.0.1:${(srv.address() as any).port}`, keyEnv: "T11", model: "a,b,c", freeTier: "", bigContext: false });
  const t = Date.now();
  const r = await askModels([fast, lazy], "p", 1000);
  const took = Date.now() - t;
  slow.close();
  srv.closeAllConnections();
  srv.close();
  assert.equal(r.models.length, 1);
  assert.equal(r.failures[0].error, "too slow, skipped to keep things fast");
  assert.ok(took < 1600, `took ${took}ms`);
});

test("a per-minute 429 with a long wait is not slept on: next model answers at once", async () => {
  const s = await fakeServer((body) => (body.model === "busy" ? [429, { error: { message: "Rate limit reached. Please try again in 37s." } }] : [200, answer(GOOD)]));
  process.env.T12 = "k";
  const llm = providerLLM({ id: "rl12", label: "", baseUrl: s.url, keyEnv: "T12", model: "busy,free", freeTier: "", bigContext: false });
  const t = Date.now();
  const r = await askModels([llm], "p", 20000);
  s.close();
  assert.equal(r.models.length, 1);
  assert.ok(Date.now() - t < 1000);
});

test("same stock twice in a day: second time comes from the saved forecast", async () => {
  const { writeCache, readCache } = await import("../lib/forecaster/cache");
  await writeCache("forecasts-test", "AAPL-x", { ok: 1 }, 60);
  assert.deepEqual(await readCache("forecasts-test", "AAPL-x"), { ok: 1 });
  await writeCache("forecasts-test", "AAPL-old", { ok: 1 }, 0.001);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(await readCache("forecasts-test", "AAPL-old"), null);
});
