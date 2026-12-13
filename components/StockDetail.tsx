"use client";
// One stock: live chart from real prices, then ONE forecast on demand (the "Forecast" button).
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CheckCircle2, Circle, Loader2, RefreshCw, Sparkles, XCircle } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { PublicForecast } from "@/lib/forecaster/pipeline";
import { formatMoney } from "@/lib/stocks";
import ForecastCard from "./ForecastCard";
import RiskNotice from "./RiskNotice";
import StockSearch from "./StockSearch";
import type { StockQuote } from "./useQuotes";

type Series = { quote: StockQuote | null; points: { date: string; close: number }[]; demo?: boolean };
type Step = "prices" | "company" | "history" | "ais" | "writeup";
type AiRow = { provider: string; ok: boolean; seconds: number; direction?: string; error?: string };

const RANGES = [
  { id: "1mo", label: "1M" },
  { id: "6mo", label: "6M" },
  { id: "1y", label: "1Y" },
  { id: "5y", label: "5Y" },
  { id: "max", label: "All" },
] as const;
const HORIZONS = [1, 3, 6, 12];
const STEPS: { id: Step; label: string }[] = [
  { id: "prices", label: "Reading the whole price history" },
  { id: "company", label: "Reading the company story and recent news" },
  { id: "history", label: "Summarising the company's history" },
  { id: "ais", label: "Asking Gemini and Groq" },
  { id: "writeup", label: "Checking the evidence and writing the summary" },
];
const ACK_KEY = "ms-risk-ack-v1";

export default function StockDetail({ symbol }: { symbol: string }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>("1y");
  const [series, setSeries] = useState<Series | null>(null);
  const [seriesError, setSeriesError] = useState("");
  const [horizon, setHorizon] = useState(3);
  const [ack, setAck] = useState(false);
  const [running, setRunning] = useState(false);
  const [step, setStep] = useState<Step | null>(null);
  const [ais, setAis] = useState<AiRow[]>([]);
  const [forecast, setForecast] = useState<PublicForecast | null>(null);
  const [fcError, setFcError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      setAck(localStorage.getItem(ACK_KEY) === "1");
    } catch {}
  }, []);

  useEffect(() => {
    let live = true;
    setSeriesError("");
    fetch(`/api/stocks/history?symbol=${encodeURIComponent(symbol)}&range=${range}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Price history unavailable");
        if (live) setSeries(d);
      })
      .catch((e) => live && setSeriesError(e.message));
    return () => {
      live = false;
    };
  }, [symbol, range]);

  useEffect(() => {
    if (!running) return;
    const t0 = Date.now();
    const id = setInterval(() => setElapsed((Date.now() - t0) / 1000), 200);
    return () => clearInterval(id);
  }, [running]);

  const run = useCallback(async () => {
    if (!ack || running) return;
    setRunning(true);
    setForecast(null);
    setFcError("");
    setAis([]);
    setStep(null);
    setElapsed(0);
    try {
      const r = await fetch("/api/forecast", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ symbol, horizon }) });
      if (!r.ok || !r.body) {
        const d = await r.json().catch(() => ({}));
        throw new Error(d.error || "The forecast service is unavailable right now.");
      }
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      let done = false;
      while (!done) {
        const chunk = await reader.read();
        done = chunk.done;
        buf += dec.decode(chunk.value ?? new Uint8Array(), { stream: !done });
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line) continue;
          const e = JSON.parse(line);
          if (e.type === "step") setStep(e.step);
          else if (e.type === "ai") setAis((a) => [...a, e]);
          else if (e.type === "error") throw new Error(e.message);
          else if (e.type === "done") {
            setForecast(e.forecast);
            setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
          }
        }
      }
    } catch (e) {
      setFcError(e instanceof Error ? e.message : "The forecast failed. Please try again.");
    } finally {
      setRunning(false);
    }
  }, [ack, running, symbol, horizon]);

  const q = series?.quote;
  const pts = series?.points ?? [];
  const first = pts[0]?.close;
  const last = pts.at(-1)?.close;
  const rangeChange = first && last ? (last / first - 1) * 100 : null;
  const up = (q?.changePct ?? 0) >= 0;
  const stepIndex = step ? STEPS.findIndex((s) => s.id === step) : -1;
  const currency = q?.currency || "USD";

  return (
    <div className="ms-detail">
      <div className="ms-detail-bar">
        <Link href="/stocks" className="ms-back"><ArrowLeft size={14} /> All stocks</Link>
        <StockSearch compact />
      </div>

      <section className="panel ms-detail-head">
        <div>
          <div className="eyebrow">{q?.exchange || "STOCK"} · {symbol}</div>
          <h1>{q?.name || symbol}</h1>
          {q ? (
            <div className="ms-detail-price">
              <b>{formatMoney(q.price, currency)}</b>
              {q.changePct != null && <span className={up ? "positive" : "negative"}>{up ? "+" : ""}{q.changePct.toFixed(2)}% today</span>}
              <small>{q.marketState === "open" ? "Market open" : "Market closed"}{q.marketTime ? " · last trade " + new Date(q.marketTime).toLocaleString() : ""}</small>
            </div>
          ) : seriesError ? <p className="notice">{seriesError}</p> : <p className="muted">Loading live price…</p>}
          {series?.demo && <div className="notice">Demo mode: simulated prices.</div>}
        </div>
      </section>

      <div className="ms-detail-grid">
        <section className="panel ms-detail-chart" aria-label="Price chart">
          <div className="panel-head">
            <div><div className="eyebrow">PRICE HISTORY</div><h3>{rangeChange != null ? <span className={rangeChange >= 0 ? "positive" : "negative"}>{rangeChange >= 0 ? "+" : ""}{rangeChange.toFixed(1)}% over this period</span> : "Price"}</h3></div>
            <div className="ms-tabs small" role="tablist" aria-label="Chart period">
              {RANGES.map((r) => <button key={r.id} role="tab" aria-selected={range === r.id} className={range === r.id ? "active" : ""} onClick={() => setRange(r.id)}>{r.label}</button>)}
            </div>
          </div>
          <div className="chart-wrap">
            {pts.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={pts}>
                  <defs><linearGradient id="msFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#6fd98a" stopOpacity={0.28} /><stop offset="100%" stopColor="#6fd98a" stopOpacity={0} /></linearGradient></defs>
                  <CartesianGrid stroke="#312c26" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: "#8a827b", fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={40} />
                  <YAxis domain={["auto", "auto"]} orientation="right" tick={{ fill: "#8a827b", fontSize: 10 }} axisLine={false} tickLine={false} width={64} />
                  <Tooltip contentStyle={{ background: "rgba(35,26,21,0.5)", border: "1px solid #3f3831", borderRadius: 10 }} formatter={(v) => formatMoney(Number(v), currency)} />
                  <Area type="monotone" dataKey="close" stroke="#6fd98a" strokeWidth={2} fill="url(#msFill)" dot={false} isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            ) : <div className="chart-empty">{seriesError || "Loading price history…"}</div>}
          </div>
          <div className="chart-meta"><span>{pts.length} data points</span><span>Source: Yahoo Finance (may be delayed)</span></div>
        </section>

        <section className="panel ms-forecast-box" aria-labelledby="fc-title">
          <div className="eyebrow">AI FORECAST ENGINE</div>
          <h2 id="fc-title">Will {q?.name || symbol} go up, down or stay stable?</h2>
          <p className="muted">Gemini and Groq each read this stock&apos;s whole price history, its company story and recent news, then vote. Every reason is checked against the real numbers.</p>
          <fieldset className="ms-horizon">
            <legend>Look ahead</legend>
            {HORIZONS.map((h) => (
              <label key={h} className={horizon === h ? "active" : ""}>
                <input type="radio" name="horizon" value={h} checked={horizon === h} onChange={() => setHorizon(h)} disabled={running} />
                {h} month{h > 1 ? "s" : ""}
              </label>
            ))}
          </fieldset>
          <label className="ms-ack">
            <input
              type="checkbox"
              checked={ack}
              onChange={(e) => {
                setAck(e.target.checked);
                try {
                  if (e.target.checked) localStorage.setItem(ACK_KEY, "1");
                  else localStorage.removeItem(ACK_KEY);
                } catch {}
              }}
            />
            <span>I understand the forecast is an AI estimate, not financial advice, and that any decision I make is my own responsibility.</span>
          </label>
          <button className="ms-forecast-button" onClick={run} disabled={!ack || running} aria-describedby="fc-hint">
            {running ? <><Loader2 size={18} className="spin" /> Forecasting… {elapsed.toFixed(0)}s</> : forecast ? <><RefreshCw size={17} /> Forecast again</> : <><Sparkles size={18} /> Forecast {symbol}</>}
          </button>
          <p id="fc-hint" className="muted small">{!ack ? "Tick the box above to enable the button." : "Usually 10 to 40 seconds. A stock already forecast today opens instantly."}</p>

          {(running || (step && !forecast)) && (
            <ol className="ms-steps" aria-live="polite">
              {STEPS.map((s, k) => {
                const state = k < stepIndex || (!running && k <= stepIndex) ? "done" : k === stepIndex ? "now" : "todo";
                return (
                  <li key={s.id} className={state}>
                    {state === "done" ? <CheckCircle2 size={14} /> : state === "now" ? <Loader2 size={14} className="spin" /> : <Circle size={14} />} {s.label}
                    {s.id === "ais" && ais.length > 0 && (
                      <ul>{ais.map((a, j) => <li key={j} className={a.ok ? "ok" : "bad"}>{a.ok ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {a.provider} {a.seconds}s {a.ok ? (a.direction ?? "").toUpperCase() : `· ${a.error}`}</li>)}</ul>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
          {fcError && <div className="notice" role="alert">{fcError}</div>}
        </section>
      </div>

      <div ref={resultRef} className="ms-result">{forecast && <ForecastCard f={forecast} />}</div>
      <RiskNotice />
    </div>
  );
}
