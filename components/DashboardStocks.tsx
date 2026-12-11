"use client";
// The stocks panel added to the crypto dashboard: stocks next to crypto, one click to a forecast.
import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";
import Sparkline from "./Sparkline";
import StockSearch from "./StockSearch";
import { useQuotes } from "./useQuotes";
import { DEFAULT_STOCKS, formatMoney } from "@/lib/stocks";

const PICKS = ["AAPL", "NVDA", "MSFT", "TSLA", "MC.PA", "ASML.AS", "7203.T", "0700.HK"];

export default function DashboardStocks() {
  const { items, demo, error } = useQuotes(PICKS);
  return (
    <section className="module-section" id="stocks">
      <div className="section-heading">
        <div>
          <div className="eyebrow">NEW · STOCKS NEXT TO CRYPTO</div>
          <h2>Stocks & AI forecast</h2>
          <p>Worldwide stocks beside your crypto. Open any company to get one clear forecast from Gemini and Groq, with checked reasons.</p>
        </div>
        <Link href="/stocks" className="ms-link-pill">All stocks <ArrowUpRight size={13} /></Link>
      </div>
      <div className="panel ms-dash-stocks">
        <StockSearch compact />
        {demo && <div className="notice">Demo mode: simulated prices.</div>}
        {error && !items.length && <p className="muted">{error}</p>}
        <div className="ms-dash-grid">
          {PICKS.map((s) => {
            const q = items.find((i) => i.symbol === s);
            const name = DEFAULT_STOCKS.find((d) => d.symbol === s)?.name ?? s;
            const up = (q?.changePct ?? 0) >= 0;
            return (
              <Link key={s} href={"/stocks/" + encodeURIComponent(s)} className="ms-dash-row">
                <span className="ms-dash-name"><b>{name}</b><small>{s}</small></span>
                {q && <Sparkline values={q.spark} up={(q.spark.at(-1) ?? 0) >= (q.spark[0] ?? 0)} width={70} height={24} />}
                <span className="ms-dash-price"><b>{q ? formatMoney(q.price, q.currency) : "—"}</b>{q?.changePct != null && <small className={up ? "positive" : "negative"}>{up ? "+" : ""}{q.changePct.toFixed(2)}%</small>}</span>
                <span className="ms-dash-cta"><Sparkles size={12} aria-hidden /> Forecast</span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
