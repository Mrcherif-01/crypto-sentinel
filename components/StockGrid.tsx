"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Sparkles } from "lucide-react";
import Sparkline from "./Sparkline";
import { useQuotes } from "./useQuotes";
import { DEFAULT_STOCKS, REGIONS, formatMoney } from "@/lib/stocks";

export default function StockGrid() {
  const { items, demo, error, loading } = useQuotes();
  const [region, setRegion] = useState<(typeof REGIONS)[number] | "All">("All");
  const rows = useMemo(
    () => DEFAULT_STOCKS.filter((d) => region === "All" || d.region === region).map((d) => ({ d, q: items.find((q) => q.symbol === d.symbol) })),
    [items, region],
  );
  return (
    <section className="ms-section" aria-labelledby="default-stocks">
      <div className="ms-section-head">
        <div>
          <div className="eyebrow">WORLDWIDE · {DEFAULT_STOCKS.length} FEATURED STOCKS</div>
          <h2 id="default-stocks">Pick a stock, get its forecast</h2>
          <p>Click any company to open its live chart and ask the AIs for a forecast. Not in the list? Use the search bar above: every listed stock works.</p>
        </div>
        <div className="ms-tabs" role="tablist" aria-label="Region">
          {(["All", ...REGIONS] as const).map((r) => (
            <button key={r} role="tab" aria-selected={region === r} className={region === r ? "active" : ""} onClick={() => setRegion(r)}>{r}</button>
          ))}
        </div>
      </div>
      {demo && <div className="notice">Demo mode: prices below are simulated, not real market data.</div>}
      {error && !items.length && <div className="notice">{error} The list still works: click a company to open it.</div>}
      <div className="ms-stock-grid">
        {rows.map(({ d, q }) => {
          const up = (q?.changePct ?? 0) >= 0;
          return (
            <Link key={d.symbol} href={"/stocks/" + encodeURIComponent(d.symbol)} className="ms-stock-card">
              <div className="ms-stock-top">
                <span className="ms-stock-logo" aria-hidden>{d.name.slice(0, 1)}</span>
                <span className="ms-stock-id"><b>{d.name}</b><small>{d.symbol} · {q?.exchange || d.region}</small></span>
                <ArrowUpRight size={15} className="ms-stock-open" aria-hidden />
              </div>
              <div className="ms-stock-mid">
                <span className="ms-stock-price">{q ? formatMoney(q.price, q.currency) : loading ? "Loading…" : "—"}</span>
                {q && q.changePct != null && <span className={up ? "positive" : "negative"}>{up ? "+" : ""}{q.changePct.toFixed(2)}%</span>}
              </div>
              {q ? <Sparkline values={q.spark} up={(q.spark.at(-1) ?? 0) >= (q.spark[0] ?? 0)} width={240} height={38} /> : <div className="ms-spark-ph" />}
              <span className="ms-stock-cta"><Sparkles size={12} aria-hidden /> Get the AI forecast</span>
            </Link>
          );
        })}
      </div>
      <p className="ms-source">Prices: Yahoo Finance, may be delayed up to 15–20 minutes depending on the exchange. Change is versus the previous session close.</p>
    </section>
  );
}
