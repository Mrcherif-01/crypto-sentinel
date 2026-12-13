"use client";
// Live strip on the landing page: crypto (Binance, from the original dashboard) + stocks (Yahoo).
import Link from "next/link";
import { useEffect, useState } from "react";
import { useQuotes } from "./useQuotes";
import { formatMoney } from "@/lib/stocks";

type Item = { key: string; label: string; price: string; change: number | null; href: string; kind: "crypto" | "stock" };
const STOCKS = ["AAPL", "NVDA", "MSFT", "TSLA", "MC.PA", "ASML.AS", "SAP.DE", "7203.T", "0700.HK", "AMZN"];

export default function LandingTicker() {
  const stocks = useQuotes(STOCKS, 90_000);
  const [crypto, setCrypto] = useState<Item[]>([]);
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch("/api/market", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!live || !Array.isArray(d?.items)) return;
          setCrypto(
            d.items.map((a: { symbol: string; price: number; change24h: number }) => ({
              key: a.symbol,
              label: a.symbol.replace("USDT", ""),
              price: formatMoney(a.price, "USD"),
              change: a.change24h,
              href: "/dashboard#markets",
              kind: "crypto" as const,
            })),
          );
        })
        .catch(() => {});
    load();
    const id = setInterval(load, 30_000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, []);
  const stockItems: Item[] = stocks.items.map((q) => ({
    key: q.symbol,
    label: q.symbol,
    price: formatMoney(q.price, q.currency),
    change: q.changePct,
    href: "/stocks/" + encodeURIComponent(q.symbol),
    kind: "stock",
  }));
  const items = [...crypto, ...stockItems];
  return (
    <section className="market-ticker ms-landing-ticker" aria-label="Live crypto and stock prices">
      <div className="market-ticker-label"><span className="ticker-live-dot" /> LIVE · CRYPTO + STOCKS</div>
      <div className="market-ticker-window">
        <div className="market-ticker-track">
          {[0, 1].map((copy) => (
            <div className="market-ticker-group" key={copy} aria-hidden={copy === 1}>
              {items.map((it) => (
                <Link className="market-ticker-item" key={it.key + copy} href={it.href} tabIndex={copy === 1 ? -1 : 0}>
                  <span className={"ticker-coin " + (it.kind === "stock" ? "ms-ticker-stock" : "ticker-" + it.label.toLowerCase())}>{it.label.slice(0, 1)}</span>
                  <b>{it.label}</b>
                  <span className="ticker-price">{it.price}</span>
                  {it.change != null && <strong className={it.change >= 0 ? "positive" : "negative"}>{it.change >= 0 ? "+" : ""}{it.change.toFixed(2)}%</strong>}
                </Link>
              ))}
              {!items.length && <span className="ticker-loading">Connecting to live market data…</span>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
