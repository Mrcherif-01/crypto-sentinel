import { NextResponse } from "next/server";
import { SYMBOLS } from "@/lib/market";
import { demoCryptoTicker, isDemoMode } from "@/lib/demo-market";

export const dynamic = "force-dynamic";

const PROVIDERS = [
  "https://data-api.binance.vision",
  "https://api.binance.com"
];

export async function GET() {
  if (isDemoMode()) return NextResponse.json({ updatedAt: new Date().toISOString(), provider: "demo", demo: true, items: demoCryptoTicker() });
  const failures: string[] = [];
  for (const host of PROVIDERS) {
    try {
      const response = await fetch(`${host}/api/v3/ticker/24hr`, {
        cache: "no-store",
        headers: { "Accept": "application/json", "User-Agent": "CryptoSentinel/1.0" },
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) {
        failures.push(`${host}: HTTP ${response.status}`);
        continue;
      }
      const all: unknown = await response.json();
      if (!Array.isArray(all)) {
        failures.push(`${host}: unexpected response`);
        continue;
      }
      const items = all
        .filter((item: any) => (SYMBOLS as readonly string[]).includes(item.symbol))
        .map((item: any) => ({
          symbol: String(item.symbol),
          price: Number(item.lastPrice),
          change24h: Number(item.priceChangePercent),
          high24h: Number(item.highPrice),
          low24h: Number(item.lowPrice),
          volume: Number(item.volume),
          quoteVolume: Number(item.quoteVolume),
          trades: Number(item.count)
        }))
        .filter((item: any) => Number.isFinite(item.price) && item.price > 0);
      if (!items.length) {
        failures.push(`${host}: no tracked symbols returned`);
        continue;
      }
      return NextResponse.json(
        { updatedAt: new Date().toISOString(), provider: host, items },
        { headers: { "Cache-Control": "public, s-maxage=10, stale-while-revalidate=20" } }
      );
    } catch (error) {
      failures.push(`${host}: ${error instanceof Error ? error.message : "request failed"}`);
    }
  }
  return NextResponse.json(
    { error: "All market data providers failed", details: failures },
    { status: 502 }
  );
}
