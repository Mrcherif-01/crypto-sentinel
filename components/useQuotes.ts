"use client";
import { useCallback, useEffect, useState } from "react";

export type StockQuote = {
  symbol: string;
  name: string;
  currency: string;
  exchange: string;
  price: number;
  changePct: number | null;
  spark: number[];
  marketTime: string | null;
  marketState: "open" | "closed";
};

/** Live stock quotes from our own API (refreshes every minute while the page is visible). */
export function useQuotes(symbols?: string[], refreshMs = 60_000) {
  const [items, setItems] = useState<StockQuote[]>([]);
  const [demo, setDemo] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const key = symbols?.join(",") ?? "";
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/stocks/quotes" + (key ? "?symbols=" + encodeURIComponent(key) : ""), { cache: "no-store" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Stock prices unavailable");
      setItems(d.items ?? []);
      setDemo(!!d.demo);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Stock prices unavailable");
    } finally {
      setLoading(false);
    }
  }, [key]);
  useEffect(() => {
    load();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, refreshMs);
    return () => clearInterval(id);
  }, [load, refreshMs]);
  return { items, demo, error, loading, reload: load };
}
