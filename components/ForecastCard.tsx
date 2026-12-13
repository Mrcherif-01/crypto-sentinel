"use client";
// One forecast, readable by a beginner and useful to a trader.
// Layout and wording follow Cherif's forecast design (verdict first, checked reasons, both audiences).
import { useState } from "react";
import { CheckCircle2, ExternalLink, Printer } from "lucide-react";
import type { PublicForecast } from "@/lib/forecaster/pipeline";
import { lifetimeChart, priceChart } from "@/lib/forecaster/chart";
import TrackBadge from "./TrackBadge";
import { answeredText, badgeText, band, COLOR, first, fmtPrice, levels, noAnswer, pct, provider, SHORT, sign, strength, targetText, topReasons, verdictPhrase, WORD } from "@/lib/forecaster/present";

function Logo({ f }: { f: PublicForecast }) {
  const [broken, setBroken] = useState(false);
  const initials =
    f.name.replace(/\(.*?\)/g, "").replace(/[^A-Za-z0-9 ]/g, "").split(" ").filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || f.symbol[0];
  if (!f.logo || broken) return <div className="ms-fc-logo ph" aria-hidden>{initials}</div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="ms-fc-logo" src={f.logo} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
}

const safeHref = (u: string | null | undefined) => (u && /^https?:\/\//i.test(u) ? u : undefined);

export default function ForecastCard({ f }: { f: PublicForecast }) {
  const head = (
    <header className="ms-fc-head">
      <Logo f={f} />
      <div className="ms-fc-id">
        <h2>{f.name}</h2>
        <span>{f.symbol} · {f.exchange} · last close {f.price} {f.currency} on {f.asOf}</span>
      </div>
    </header>
  );

  if (noAnswer(f)) {
    return (
      <article className="panel ms-fc ms-fc-none">
        {head}
        <div className="ms-fc-badge weak">NO FORECAST</div>
        <p className="ms-fc-verdict">None of the AIs gave a usable answer this time. Please try again in a few minutes.</p>
        <ul className="ms-fc-errors">{f.failures.map((e, i) => <li key={i}><b>{provider(e.model)}</b>: {e.error}</li>)}</ul>
        <p className="muted small">Simple trend check (no AI): {SHORT[f.baseline.direction]}, {f.baseline.reason}.</p>
      </article>
    );
  }

  const color = COLOR[f.direction];
  const lv = levels(f);
  const i = f.indicators;
  const bull = first(f, (m) => m.bullCase);
  const bear = first(f, (m) => m.bearCase);
  const inv = first(f, (m) => m.invalidation);
  const catalysts = [...new Set(f.models.flatMap((m) => m.catalysts))].slice(0, 4);
  const t = targetText(f);
  const reasons = topReasons(f);
  const unverified = f.models.reduce((a, m) => a + m.reasons.filter((r) => r.grounding === "unverified").length, 0);
  const b = f.backtest;
  const phrase = verdictPhrase(f);
  const [before, after] = phrase.split(WORD[f.direction]);
  const chartSvg = priceChart({ daily: f.chart.daily, horizonMonths: f.horizonMonths, expectedMovePct: f.expectedMovePct, annualVolPct: f.annualVolPct, support: lv.support, resistance: lv.resistance, color, currency: f.currency });
  const lifeSvg = lifetimeChart(f.chart.monthly, color);
  const kv = (k: string, v: string) => <div key={k}><span>{k}</span><b>{v}</b></div>;

  return (
    <article className={"panel ms-fc ms-fc-" + f.direction} style={{ ["--c" as string]: color }} aria-label={`Forecast for ${f.name}`}>
      {f.demo && <div className="ms-fc-demo">DEMO · fake company, fake prices and fake AIs</div>}
      <div className="ms-fc-toprow">
        {head}
        <div className={"ms-fc-badge" + (f.consensus === "split" || f.consensus === "single" ? " weak" : "")}>
          {f.direction === "up" ? "▲" : f.direction === "down" ? "▼" : "■"} {badgeText(f)}
        </div>
      </div>

      <p className="ms-fc-verdict">
        {(before ?? "").replace(/^./, (c) => c.toUpperCase())}<b>{WORD[f.direction]}</b>{after} over the next {f.horizonMonths} month{f.horizonMonths > 1 ? "s" : ""}
        {t && <><br /><span className="ms-fc-target">Estimated range: {t}</span></>}
      </p>
      <div className="ms-fc-conf">
        <div className="ms-fc-bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(f.confidence * 100)} aria-label="Confidence"><i style={{ width: `${Math.round(f.confidence * 100)}%` }} /></div>
        <span>Confidence {pct(f.confidence)}, {strength(f.confidence)} · {answeredText(f)} · {band(f)}</span>
      </div>

      {f.synthesis && (
        <div className="ms-fc-two">
          <div className="ms-fc-plain"><h3>In plain words</h3><p>{f.synthesis.plain}</p></div>
          <div className="ms-fc-trader"><h3>For traders</h3><p>{f.synthesis.trader}</p></div>
        </div>
      )}

      <div className="ms-fc-chart" dangerouslySetInnerHTML={{ __html: chartSvg + lifeSvg }} />

      <h3>Why</h3>
      <ol className="ms-fc-why">
        {reasons.length ? reasons.map((r, k) => (
          <li key={k}>
            <b>{r.point}</b>
            {r.evidence && <span className="ev">{r.evidence}{r.grounding === "verified" && <em className="ok" title="Every number in this evidence was found in the real data we gave the AI"><CheckCircle2 size={12} aria-hidden /> checked</em>}</span>}
          </li>
        )) : <li>No checked reasons were given.</li>}
      </ol>
      {unverified > 0 && <p className="muted small">{unverified} AI claim{unverified > 1 ? "s were" : " was"} hidden because {unverified > 1 ? "their" : "its"} numbers were not in our data.</p>}

      {(bull || bear) && (
        <div className="ms-fc-cases">
          <div className="bull"><h3>Best case</h3><p>{bull}</p></div>
          <div className="bear"><h3>Worst case</h3><p>{bear}</p></div>
        </div>
      )}
      {catalysts.length > 0 && <><h3>What to watch</h3><ul className="ms-fc-cat">{catalysts.map((c, k) => <li key={k}>{c}</li>)}</ul></>}

      <details open>
        <summary><h3>Trader numbers</h3></summary>
        <div className="ms-fc-kv">
          {kv("Trend", `${i.trend}${i.cross ? `, ${i.cross}` : ""}`)}
          {kv("50 / 200-day avg", `${i.sma50 ?? "–"} / ${i.sma200 ?? "–"}`)}
          {kv("RSI (14)", `${i.rsi14 ?? "–"} ${i.rsiLabel ?? ""}`)}
          {kv("52-week range", `${i.low52} – ${i.high52}`)}
          {kv("From 52w high", `${i.fromHigh52Pct}%`)}
          {kv("Volatility", `${f.annualVolPct}% / year`)}
          {kv("Support / resistance", `${fmtPrice(lv.support)} / ${fmtPrice(lv.resistance)}`)}
          {kv("Volume vs 1y avg", i.volumeTrendPct == null ? "–" : `${sign(i.volumeTrendPct)}%`)}
        </div>
        {inv && <p className="small"><b>The view is wrong if:</b> {inv}</p>}
      </details>

      {b && (
        <details>
          <summary><h3>Backtest of simple rules (past prices)</h3></summary>
          <p className="small">Simple rules applied to this stock every month from {b.from} to {b.to} ({b.periods} tests, {b.horizonMonths}-month outcome) were right this often. An AI forecast is only worth something if it beats these.</p>
          <table className="ms-fc-bt"><tbody>{b.rules.map((r) => <tr key={r.rule}><td>{r.rule}</td><td><div className="hb"><i style={{ width: `${r.hitRatePct}%` }} /></div></td><td>{r.hitRatePct}%</td></tr>)}</tbody></table>
          <p className="muted small">What actually happened: up {b.actualMix.up}% · down {b.actualMix.down}% · stable {b.actualMix.stable}% of the time.</p>
        </details>
      )}

      <details>
        <summary><h3>Each AI&apos;s answer</h3></summary>
        <table className="ms-fc-ais"><tbody>
          {f.models.map((m) => <tr key={m.model}><td>{provider(m.model)}</td><td style={{ color: COLOR[m.direction] }}>{SHORT[m.direction]}</td><td>{pct(m.confidence)}</td><td>{m.headline}</td></tr>)}
          {f.failures.map((e) => <tr key={e.model}><td>{provider(e.model)}</td><td colSpan={3} className="muted">no answer: {e.error}</td></tr>)}
        </tbody></table>
        <p className="muted small">Summary written by {f.synthesis?.by === "rules" ? "our own rules from the numbers" : provider(f.synthesis?.by ?? "")}. The momentum rule alone says {SHORT[f.baseline.direction]} ({f.baseline.reason}).</p>
      </details>

      {f.headlines && f.headlines.length > 0 && (
        <details>
          <summary><h3>Headlines the AIs read</h3></summary>
          <ul className="ms-fc-news">{f.headlines.map((h, k) => <li key={k}><a href={safeHref(h.link)} target="_blank" rel="noopener noreferrer nofollow">{h.title} <ExternalLink size={11} aria-hidden /></a><small>{h.date}</small></li>)}</ul>
        </details>
      )}

      <p className="ms-fc-src muted small">
        Sources: prices from Yahoo Finance{f.source && safeHref(f.source) ? <>, company history from <a href={safeHref(f.source)} target="_blank" rel="noopener noreferrer">Wikipedia</a></> : null}, headlines from Google News. AIs: Google Gemini and Groq.
        {f.cached ? " Saved forecast from earlier today (same data, no new AI call)." : f.timings?.total ? ` Made in ${f.timings.total}.` : ""}
      </p>
      <TrackBadge symbol={f.symbol} horizon={f.horizonMonths} track={f.track} demo={f.demo} />
      <p className="ms-fc-disclaimer">{f.disclaimer}</p>
      <button type="button" className="ms-ghost-button" onClick={() => window.print()}><Printer size={13} aria-hidden /> Print or save as PDF</button>
    </article>
  );
}
