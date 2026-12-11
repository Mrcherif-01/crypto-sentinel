import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Download, MinusCircle, XCircle } from "lucide-react";
import SiteNav from "@/components/SiteNav";
import RiskNotice from "@/components/RiskNotice";
import SiteFooter from "@/components/SiteFooter";
import { publicStats, type PublicStats } from "@/lib/track/public";
import { headline, MIN_RESULTS, type GroupStats, type PredictorScore } from "@/lib/track/stats";
import { COLOR, SHORT } from "@/lib/forecaster/present";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "AI forecast track record — Crypto Sentinel",
  description: "Every stock forecast is saved when it is made and scored in public when its horizon ends. Real hit rates for each AI, compared with simple rules.",
  alternates: { canonical: "/track-record" },
};

const TABS = [
  { id: "all", label: "All horizons" },
  { id: "1", label: "1 month" },
  { id: "3", label: "3 months" },
  { id: "6", label: "6 months" },
  { id: "12", label: "12 months" },
];

function Bar({ p }: { p: PredictorScore }) {
  return (
    <div className="ms-tr-bar" aria-hidden>
      <i className={p.kind} style={{ width: `${p.ratePct}%` }} />
      {p.total > 0 && <s style={{ left: `${p.lowPct}%`, width: `${Math.max(0.6, p.highPct - p.lowPct)}%` }} />}
      <u style={{ left: "33.3%" }} title="Random guessing between up, down and stable" />
    </div>
  );
}

function Results({ g, label }: { g: GroupStats; label: string }) {
  const verdictWord = { better: "beat", worse: "did worse than", "no-difference": "were not clearly different from", "too-few": "cannot yet be compared with" } as const;
  return (
    <>
      <p className="ms-tr-headline">{headline(g, label)}</p>
      <div className="panel ms-tr-table" role="table" aria-label="Hit rates">
        <div className="ms-tr-row head" role="row"><span role="columnheader">Who</span><span role="columnheader">Hit rate (bar) · likely range (line)</span><span role="columnheader">Right</span><span role="columnheader">Rate</span><span role="columnheader">95% range</span></div>
        {g.predictors.map((p) => (
          <div key={p.key} className={"ms-tr-row " + p.kind} role="row">
            <span role="cell">{p.label}</span>
            <span role="cell"><Bar p={p} /></span>
            <span role="cell">{p.right} / {p.total}</span>
            <span role="cell"><b>{p.total ? `${p.ratePct}%` : "–"}</b></span>
            <span role="cell" className="muted">{p.total ? `${p.lowPct}–${p.highPct}%` : "–"}</span>
          </div>
        ))}
        <p className="muted small ms-tr-note">The dashed mark is 33%, what random guessing between up, down and stable would score on average. The thin line is the 95% range: with this many results, the real hit rate is very likely inside it. Ranges that overlap a lot mean we cannot tell the two apart yet.</p>
      </div>
      <ul className="ms-tr-compare">
        {g.comparisons.map((c) => (
          <li key={c.baseline}>
            Against <b>{c.baseline}</b>: the AIs {verdictWord[c.result]} it
            {c.result === "too-few" ? ` (needs at least ${MIN_RESULTS} results, we have ${c.n}).` : ` (AI right and rule wrong ${c.aiOnly} times, the reverse ${c.ruleOnly} times; paired test at 95%).`}
          </li>
        ))}
        <li>What actually happened: up {g.mix.up}, down {g.mix.down}, stable {g.mix.stable} times.</li>
      </ul>
    </>
  );
}

function Empty({ s }: { s: PublicStats }) {
  return (
    <div className="panel ms-tr-empty">
      <h2>No results yet, on purpose.</h2>
      <p>
        A forecast can only be judged once its time is up. The site started saving forecasts recently, so none has reached its end date yet.
        We will not show any hit rate before that, and we will never fill this page with made-up numbers.
      </p>
      <p>
        <b>{s.pending}</b> forecast{s.pending === 1 ? " is" : "s are"} waiting for their result.
        {s.nextDue ? <> The first one will be scored on <b>{s.nextDue}</b>.</> : <> Make a forecast on any <Link href="/stocks">stock page</Link> to start the record.</>}
      </p>
    </div>
  );
}

const fmt = (x: number) => (x >= 1000 ? x.toFixed(0) : x >= 100 ? x.toFixed(1) : x.toFixed(2));

export default async function TrackRecordPage({ searchParams }: { searchParams: Promise<{ h?: string }> }) {
  const { h: rawH } = await searchParams;
  const h = TABS.some((t) => t.id === rawH) ? rawH! : "all";
  let s: PublicStats | null = null;
  try {
    s = await publicStats();
  } catch {}
  const g = s?.groups[h];
  const label = h === "all" ? "" : ` ${h}-month`;
  const rows = (s?.recent ?? []).filter((r) => h === "all" || String(r.horizonMonths) === h).slice(0, 20);

  return (
    <main className="about-shell">
      <SiteNav />
      <div className="about-wrap">
        <section className="ms-stocks-hero">
          <div className="about-kicker"><span /> TRACK RECORD · EVERY FORECAST, SCORED IN PUBLIC</div>
          <h1>Real results, <em>not claims.</em></h1>
          <p>
            Every stock forecast the site makes is saved the moment it is shown: the price, the verdict, the confidence and what each AI said.
            When its horizon ends, a daily job downloads the real price and marks it right or wrong. Wins and losses stay here, side by side with simple rules that use no AI at all.
          </p>
        </section>

        {s?.demo && <div className="ms-tr-demo" role="alert">DEMO DATA · these numbers are made up to preview the page. They are not real results.</div>}
        {s && s.storage === "memory" && <div className="ms-tr-warn" role="note">Storage is not switched on for this deployment (no Upstash Redis), so forecasts are not being kept between restarts. The site owner needs to add it before results can build up.</div>}

        {!s ? (
          <div className="panel ms-tr-empty"><h2>Track record unavailable right now.</h2><p>Please try again in a minute.</p></div>
        ) : (
          <>
            <div className="ms-tr-tiles">
              <div><span>Forecasts saved</span><b>{s.tracked}</b></div>
              <div><span>Waiting for result</span><b>{s.pending}</b></div>
              <div><span>Scored</span><b>{s.scored}</b></div>
              <div><span>Next result</span><b>{s.nextDue ?? "–"}</b></div>
            </div>

            <nav className="ms-tr-tabs" aria-label="Forecast horizon">
              {TABS.map((t) => <Link key={t.id} href={t.id === "all" ? "/track-record" : `/track-record?h=${t.id}`} aria-current={t.id === h ? "page" : undefined}>{t.label}</Link>)}
            </nav>

            {g && g.n ? <Results g={g} label={label} /> : s.scored ? <div className="panel ms-tr-empty"><h2>No{label} results yet.</h2><p>Other horizons already have results: pick another tab.</p></div> : <Empty s={s} />}

            {rows.length > 0 && (
              <>
                <h2 className="ms-tr-h2">Latest results</h2>
                <p className="muted small">The {rows.length} most recent, wins and losses alike. The CSV below has every one.</p>
                <div className="ms-tr-list-wrap">
                  <table className="ms-tr-list">
                    <thead><tr><th>Made on</th><th>Stock</th><th>Horizon</th><th>AI verdict</th><th>Each AI</th><th>Momentum rule</th><th>Real move</th><th>Result</th></tr></thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.id}>
                          <td>{r.asOf}</td>
                          <td><Link href={`/stocks/${encodeURIComponent(r.symbol)}`}><b>{r.symbol}</b></Link><small>{r.name} · {fmt(r.price)} {r.currency}</small></td>
                          <td>{r.horizonMonths} mo<small>until {r.dueDate}</small></td>
                          <td style={{ color: COLOR[r.direction] }}>{SHORT[r.direction]}<small>{Math.round(r.confidence * 100)}%</small></td>
                          <td>{r.models.map((m) => <span key={m.provider} className="ms-tr-ai" style={{ color: COLOR[m.direction] }}>{m.provider} {SHORT[m.direction]}</span>)}</td>
                          <td style={{ color: COLOR[r.momentum] }}>{SHORT[r.momentum]}</td>
                          <td>{r.movePct == null ? "–" : `${r.movePct > 0 ? "+" : ""}${r.movePct}%`}<small>{r.actual ? SHORT[r.actual] : ""}</small></td>
                          <td>{r.void ? <span className="muted"><MinusCircle size={14} aria-hidden /> not scored<small>{r.void}</small></span> : r.right ? <span className="ok"><CheckCircle2 size={14} aria-hidden /> right</span> : <span className="bad"><XCircle size={14} aria-hidden /> wrong</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <p className="small"><a className="ms-ghost-button" href="/api/track/export"><Download size={13} aria-hidden /> Download every scored forecast (CSV)</a> <span className="muted">Updated {s.generatedAt.slice(0, 16).replace("T", " ")} UTC.</span></p>
          </>
        )}

        <section className="panel ms-tr-how">
          <h2>How the scoring works</h2>
          <ol>
            <li><b>Saved when shown.</b> Only forecasts made by this site&apos;s own server are saved, exactly as the visitor saw them. Nobody can add, edit or delete one, and there is no way to send a forecast in from outside.</li>
            <li><b>Right or wrong, with the same rule the AIs were given.</b> Each forecast says UP, DOWN or STABLE over 1, 3, 6 or 12 months, with a &quot;stable&quot; band (for example ±4%) based on how much that stock usually moves. On the end date we compare the real closing price with the price on the day of the forecast, using that same band. Prices are adjusted for splits and dividends, both taken from one fresh download.</li>
            <li><b>Compared with rules that use no AI.</b> &quot;Momentum&quot; says the stock keeps doing what it did over the past year. &quot;Always UP&quot; just bets that shares rise, which they often do. If the AIs cannot beat these, their forecasts add nothing.</li>
            <li><b>One forecast per stock at a time.</b> While a 3-month forecast for a stock is waiting for its result, new 3-month forecasts for that stock are shown but not counted. That way nobody can inflate the numbers by asking about the same stock again and again, and results never overlap.</li>
            <li><b>Honest uncertainty.</b> With few results, luck dominates: 6 right out of 10 can happen by chance. That is why every rate comes with its 95% range, and why we only call a difference real when a paired test says it is bigger than chance, with at least {MIN_RESULTS} results. Forecasts made in the same weeks tend to move together (a market crash hits every stock), so early numbers can swing.</li>
            <li><b>Nothing hidden.</b> If a stock stops trading and no end price exists, the forecast is listed as &quot;not scored&quot; instead of quietly disappearing. The full list can be downloaded as a CSV file.</li>
          </ol>
          <p className="muted small">We do not test the AIs on past prices: they were trained on that history, so they would be grading their own homework. Only forecasts about a future nobody knew yet count here.</p>
        </section>

        <RiskNotice />
        <SiteFooter />
      </div>
    </main>
  );
}
