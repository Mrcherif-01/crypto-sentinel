// Owner-only checks: is everything connected, and does the whole scoring chain work right now?
import "server-only";
import { availableProviders } from "../forecaster/config";
import { autoEnabled, autoHorizons, autoPerRun } from "./auto";
import { durable, kv } from "./kv";
import { KEYS, toRecord, type TrackRecord } from "./record";
import { outcomeFrom, yahooCloses, type FetchCloses } from "./score";
import { addMonthsPure } from "./dates";

export async function health() {
  const store = kv();
  let storage: { ok: boolean; durable: boolean; ms?: number; error?: string } = { ok: false, durable: durable() };
  const t = Date.now();
  try {
    const probe = `probe-${t}`;
    await store.setNX(KEYS.test("probe"), probe, 60);
    await store.get(KEYS.test("probe"));
    storage = { ok: true, durable: durable(), ms: Date.now() - t };
  } catch (e) {
    storage = { ok: false, durable: durable(), error: String((e as Error)?.message).slice(0, 80) };
  }
  const read = async (k: string) => JSON.parse((await store.get(k).catch(() => null)) ?? "null");
  const [tracked, pending, scored, nextDue, lastScore, lastAuto] = await Promise.all([
    store.zcard(KEYS.all).catch(() => -1),
    store.zcard(KEYS.due).catch(() => -1),
    store.zcard(KEYS.scored).catch(() => -1),
    store.zminScore(KEYS.due).catch(() => null),
    read(KEYS.lastScore),
    read(KEYS.lastAuto),
  ]);
  const ais = availableProviders().map((p) => p.label);
  const problems = [
    !storage.durable && "Supabase server storage is not configured: set SUPABASE_SERVICE_ROLE_KEY in the Vercel Production environment.",
    storage.durable && !storage.ok && "Supabase track storage is configured but did not answer: check the service-role key and apply migration 0002_track_record_supabase.sql.",
    !ais.length && "No AI key: set GEMINI_API_KEY and/or GROQ_API_KEY.",
    !lastScore && "The daily scoring job has not run yet (it runs at 06:30 UTC; check Vercel → Settings → Cron Jobs).",
  ].filter(Boolean);
  return {
    ok: problems.length === 0,
    problems,
    storage,
    ais,
    counts: { tracked, pending, scored, nextDue: nextDue == null ? null : new Date(nextDue).toISOString().slice(0, 10) },
    lastScore,
    lastAuto,
    autoForecast: { enabled: autoEnabled(), horizons: autoHorizons(), perRun: autoPerRun() },
    checkedAt: new Date().toISOString(),
  };
}

/**
 * Proves the whole chain works today instead of in 3 months: a TEST forecast dated 45 days ago with a
 * 1-month horizon is written to storage (separate test keys, kept 1 day, never in the public numbers),
 * read back, scored with real prices downloaded now, and the outcome is written and read back.
 */
export async function selfTest(symbol = "AAPL", fetchCloses: FetchCloses = yahooCloses, now = new Date()) {
  const steps: { step: string; ok: boolean; detail: string }[] = [];
  const store = kv();
  const asOf = new Date(now.getTime() - 45 * 86_400_000).toISOString().slice(0, 10);
  const base = toRecord(
    { symbol, name: `TEST ${symbol}`, currency: "USD", asOf, price: 1, horizonMonths: 1, stableBandPct: 3, direction: "up", confidence: 0.5, consensus: "single", models: [{ model: "test:none", direction: "up", confidence: 0.5 } as any], baseline: { direction: "stable", reason: "test" }, demo: false },
    now,
  );
  if (!base) return { ok: false, steps: [{ step: "build test record", ok: false, detail: "invalid ticker" }] };
  const rec: TrackRecord = { ...base, id: `TEST-${base.id}-${now.getTime()}`, name: `TEST ${symbol} (self-test, not a real forecast)` };
  const key = KEYS.test(rec.id);
  try {
    await store.setNX(key, JSON.stringify(rec), 86_400);
    const back = JSON.parse((await store.get(key)) ?? "null");
    steps.push({ step: "save a test forecast and read it back", ok: back?.id === rec.id, detail: durable() ? "Supabase PostgreSQL" : "memory only (NOT durable)" });
  } catch (e) {
    steps.push({ step: "save a test forecast and read it back", ok: false, detail: String((e as Error)?.message).slice(0, 80) });
    return { ok: false, steps };
  }
  let closes = null;
  try {
    closes = await fetchCloses(symbol, new Date(Date.parse(asOf) - 10 * 86_400_000).toISOString().slice(0, 10), now.toISOString().slice(0, 10));
    steps.push({ step: "download real prices from Yahoo", ok: !!closes?.length, detail: `${closes?.length ?? 0} daily closes` });
  } catch (e) {
    steps.push({ step: "download real prices from Yahoo", ok: false, detail: String((e as Error)?.message).slice(0, 80) });
  }
  const outcome = closes ? outcomeFrom({ ...rec, dueDate: addMonthsPure(asOf, 1) }, closes, now) : null;
  steps.push({
    step: "score it with the stable-band rule",
    ok: !!outcome,
    detail: outcome ? `${outcome.startDate} ${outcome.startClose} → ${outcome.endDate} ${outcome.endClose}: ${outcome.movePct}% = ${outcome.actual.toUpperCase()} (test said UP: ${outcome.actual === "up" ? "right" : "wrong"})` : "no price on/after the due date",
  });
  if (outcome) {
    await store.set(key, JSON.stringify({ ...rec, outcome }));
    const back = JSON.parse((await store.get(key)) ?? "null");
    steps.push({ step: "save the result and read it back", ok: back?.outcome?.actual === outcome.actual, detail: "test keys expire after 1 day" });
  }
  return { ok: steps.every((s) => s.ok), steps };
}
