import assert from "node:assert/strict";
import { beforeEach, test } from "vitest";
import { clearMemoryKV, kv } from "../lib/track/kv";
import { addMonths, KEYS, readRecords, recordForecast, toRecord } from "../lib/track/record";
import { label, outcomeFrom, runScoring } from "../lib/track/score";
import { compare, computeStats, headline, wilson } from "../lib/track/stats";
import { cell, toCsv } from "../lib/track/csv";
import { demoStats } from "../lib/track/demo";

const base = (over: Record<string, unknown> = {}) =>
  ({
    symbol: "AAPL",
    name: "Apple Inc.",
    currency: "USD",
    asOf: "2026-01-30",
    price: 100,
    horizonMonths: 3,
    stableBandPct: 4,
    direction: "up",
    confidence: 0.5,
    consensus: "majority",
    models: [
      { model: "gemini:gemini-3.5-flash-lite", direction: "up", confidence: 0.6 },
      { model: "groq:openai/gpt-oss-120b", direction: "down", confidence: 0.4 },
    ],
    baseline: { direction: "stable", reason: "x" },
    demo: false,
    ...over,
  }) as any;

beforeEach(() => {
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.KV_REST_API_URL;
  clearMemoryKV();
});

test("addMonths keeps the day and clamps month ends", () => {
  assert.equal(addMonths("2026-01-30", 1), "2026-02-28");
  assert.equal(addMonths("2026-01-30", 3), "2026-04-30");
  assert.equal(addMonths("2026-11-15", 3), "2027-02-15");
  assert.equal(addMonths("2024-01-31", 1), "2024-02-29");
});

test("toRecord: only real forecasts with an AI answer, sanitised text", () => {
  assert.equal(toRecord(base({ demo: true })), null);
  assert.equal(toRecord(base({ models: [] })), null);
  assert.equal(toRecord(base({ symbol: "AA PL;DROP" })), null);
  assert.equal(toRecord(base({ horizonMonths: 2 })), null);
  const r = toRecord(base({ name: '<script>alert("x")</script> Apple' }))!;
  assert.equal(r.id, "AAPL-2026-01-30-h3");
  assert.equal(r.dueDate, "2026-04-30");
  assert.ok(!/[<>"]/.test(r.name));
  assert.deepEqual(r.models.map((m) => m.provider), ["Gemini", "Groq"]);
  assert.equal(r.baselines.momentum, "stable");
});

test("recordForecast: one open forecast per stock and horizon", async () => {
  const now = new Date("2026-01-30T15:00:00Z");
  const a = await recordForecast(base(), now);
  assert.deepEqual(a, { saved: true, id: "AAPL-2026-01-30-h3", dueDate: "2026-04-30", madeOn: "2026-01-30" });
  const again = await recordForecast(base(), now); // same forecast regenerated the same day
  assert.equal(again?.saved, true);
  const later = await recordForecast(base({ asOf: "2026-02-10", direction: "down" }), new Date("2026-02-10T15:00:00Z"));
  assert.equal(later?.saved, false);
  assert.equal(later?.id, "AAPL-2026-01-30-h3");
  const other = await recordForecast(base({ horizonMonths: 1 }), now); // another horizon is separate
  assert.equal(other?.saved, true);
  assert.equal(await kv().zcard(KEYS.all), 2);
  assert.equal(await recordForecast(base({ demo: true }), now), null);
});

test("label and outcome use the same stable band and one price download", () => {
  assert.equal(label(4.1, 4), "up");
  assert.equal(label(-4.1, 4), "down");
  assert.equal(label(3.9, 4), "stable");
  const rec = toRecord(base())!;
  const closes = [
    { date: "2026-01-29", close: 99 },
    { date: "2026-01-30", close: 50 }, // adjusted (e.g. after a 2:1 split)
    { date: "2026-04-29", close: 52 },
    { date: "2026-05-01", close: 55 }, // first close on/after the due date (Apr 30 was a holiday)
  ];
  const o = outcomeFrom(rec, closes)!;
  assert.equal(o.startDate, "2026-01-30");
  assert.equal(o.endDate, "2026-05-01");
  assert.equal(o.movePct, 10);
  assert.equal(o.actual, "up");
  assert.equal(outcomeFrom(rec, closes.slice(0, 3)), null); // not known yet
});

test("runScoring scores due forecasts, waits for missing prices, voids dead tickers", async () => {
  await recordForecast(base(), new Date("2026-01-30T15:00:00Z"));
  await recordForecast(base({ symbol: "DEAD", asOf: "2026-01-05", horizonMonths: 1 }), new Date("2026-01-05T15:00:00Z"));
  await recordForecast(base({ symbol: "MSFT", asOf: "2026-12-01" }), new Date("2026-12-01T15:00:00Z")); // not due
  const fetchCloses = async (symbol: string) =>
    symbol === "DEAD" ? null : [{ date: "2026-01-30", close: 100 }, { date: "2026-04-30", close: 90 }];

  const early = await runScoring({ now: new Date("2026-02-06T06:00:00Z"), fetchCloses });
  assert.equal(early.scored, 0);
  assert.equal(early.waiting, 1); // DEAD is due, price missing, not yet void

  const r = await runScoring({ now: new Date("2026-05-02T06:00:00Z"), fetchCloses });
  assert.equal(r.scored, 1);
  assert.equal(r.voided, 1);
  assert.equal(r.stats.pending, 1);
  assert.equal(r.stats.scored, 1);
  assert.equal(r.stats.voided, 1);
  const [rec] = await readRecords(["AAPL-2026-01-30-h3"]);
  assert.equal(rec.outcome?.actual, "down");
  const g = r.stats.groups["3"];
  assert.equal(g.n, 1);
  const by = Object.fromEntries(g.predictors.map((p) => [p.key, p.right]));
  assert.deepEqual(by, { combined: 0, "ai:Gemini": 0, "ai:Groq": 1, momentum: 0, "always-up": 0 });
  assert.match(headline(g, " 3-month"), /too few/);
  // Scoring twice changes nothing.
  const again = await runScoring({ now: new Date("2026-05-03T06:00:00Z"), fetchCloses });
  assert.equal(again.scored, 0);
  assert.equal(again.stats.scored, 1);
});

test("wilson interval and paired comparison are honest", () => {
  const [lo, hi] = wilson(6, 10);
  assert.ok(lo < 0.33 && hi > 0.8, `6/10 should be very uncertain: ${lo}-${hi}`);
  const [lo2, hi2] = wilson(600, 1000);
  assert.ok(hi2 - lo2 < 0.07);
  assert.equal(compare("x", Array(10).fill([true, false])).result, "too-few");
  assert.equal(compare("x", [...Array(40).fill([true, false]), ...Array(10).fill([false, true])]).result, "better");
  assert.equal(compare("x", [...Array(22).fill([true, false]), ...Array(18).fill([false, true])]).result, "no-difference");
});

test("empty stats say there is nothing to show; demo stats are flagged", () => {
  const s = computeStats([], { tracked: 3, pending: 3, nextDue: "2027-03-11" });
  assert.equal(s.groups.all.n, 0);
  assert.match(headline(s.groups.all), /No forecast has reached/);
  assert.equal(s.demo, undefined);
  const d = demoStats();
  assert.equal(d.demo, true);
  assert.ok(d.groups.all.n > 30);
});

test("CSV export cannot inject spreadsheet formulas", () => {
  assert.equal(cell("=HYPERLINK(1)"), `"'=HYPERLINK(1)"`);
  assert.equal(cell("-3.5"), `"-3.5"`);
  assert.equal(cell('a"b'), `"a""b"`);
  const csv = toCsv([{ ...toRecord(base())!, name: "@evil" }]);
  assert.ok(csv.includes(`"'@evil"`));
});
