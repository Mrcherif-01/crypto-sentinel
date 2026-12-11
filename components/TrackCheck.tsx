"use client";
// Owner tools: status of the track record, and a self-test that proves the scoring chain works today.
import { useState } from "react";

type Step = { step: string; ok: boolean; detail: string };

export default function TrackCheck() {
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState("");
  const [status, setStatus] = useState<any>(null);
  const [test, setTest] = useState<{ ok: boolean; steps: Step[] } | null>(null);
  const [error, setError] = useState("");

  async function call(path: string, method: "GET" | "POST") {
    setBusy(path);
    setError("");
    try {
      const r = await fetch(path, { method, headers: { authorization: `Bearer ${secret.trim()}` }, cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      return d;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
      return null;
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="panel ms-tr-check">
      <label>
        CRON_SECRET
        <input type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="paste the secret" />
      </label>
      <div className="ms-tr-check-buttons">
        <button type="button" className="ms-forecast-button" disabled={!secret || !!busy} onClick={async () => setStatus(await call("/api/track/health", "GET"))}>{busy === "/api/track/health" ? "Checking…" : "1. Check status"}</button>
        <button type="button" className="ms-forecast-button" disabled={!secret || !!busy} onClick={async () => setTest(await call("/api/track/selftest", "POST"))}>{busy === "/api/track/selftest" ? "Testing…" : "2. Run the self-test"}</button>
      </div>
      {error && <p className="ms-tr-bad">{error}</p>}
      {status && (
        <div className="ms-tr-check-out">
          <h3>{status.ok ? "✅ Everything is connected" : "⚠️ Something needs fixing"}</h3>
          {status.problems?.length > 0 && <ul>{status.problems.map((p: string) => <li key={p}>{p}</li>)}</ul>}
          <ul>
            <li>Storage: {status.storage.durable ? "Upstash Redis" : "memory only (not durable)"}, {status.storage.ok ? `answers in ${status.storage.ms} ms` : `not answering ${status.storage.error ?? ""}`}</li>
            <li>AIs with a key: {status.ais.join(", ") || "none"}</li>
            <li>Forecasts saved: {status.counts.tracked} · waiting: {status.counts.pending} · scored: {status.counts.scored} · next result: {status.counts.nextDue ?? "–"}</li>
            <li>Last scoring run: {status.lastScore ? `${status.lastScore.at.slice(0, 16).replace("T", " ")} UTC, scored ${status.lastScore.scored}` : "never yet"}</li>
            <li>Auto-forecast: {status.autoForecast.enabled ? `on (${status.autoForecast.horizons.join(" and ")} months, up to ${status.autoForecast.perRun} per run)` : "off"}; last run: {status.lastAuto ? `${status.lastAuto.at.slice(0, 16).replace("T", " ")} UTC, made ${status.lastAuto.made.length}${status.lastAuto.failed.length ? `, failed ${status.lastAuto.failed.length}` : ""}` : "never yet"}</li>
          </ul>
        </div>
      )}
      {test && (
        <div className="ms-tr-check-out">
          <h3>{test.ok ? "✅ Self-test passed: saving, prices and scoring all work" : "⚠️ Self-test failed"}</h3>
          <ol>{test.steps.map((s) => <li key={s.step}>{s.ok ? "✅" : "❌"} {s.step}: <span className="muted">{s.detail}</span></li>)}</ol>
          <p className="muted small">The test forecast is stored under separate test keys for one day and is never shown in the public track record.</p>
        </div>
      )}
    </div>
  );
}
