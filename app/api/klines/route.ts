import { NextResponse } from "next/server";
import { SYMBOLS } from "@/lib/market";
import { demoCandles, isDemoMode } from "@/lib/demo-market";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const symbol = searchParams.get("symbol") || "BTCUSDT";
  if (!(SYMBOLS as readonly string[]).includes(symbol)) {
    return NextResponse.json({ error: "Unsupported market symbol" }, { status: 400 });
  }

  if (isDemoMode()) return NextResponse.json({ symbol, demo: true, candles: demoCandles(symbol) });
  const failures: string[] = [];
  for (const host of ["https://data-api.binance.vision", "https://api.binance.com"]) {
    try {
      const url = new URL(`${host}/api/v3/klines`);
      url.searchParams.set("symbol", symbol);
      url.searchParams.set("interval", "1h");
      url.searchParams.set("limit", "36");
      const response = await fetch(url, {
        cache: "no-store",
        headers: { "Accept": "application/json", "User-Agent": "CryptoSentinel/1.0" },
        signal: AbortSignal.timeout(12000)
      });
      if (!response.ok) {
        failures.push(`${host}: HTTP ${response.status}`);
        continue;
      }
      const rows = await response.json();
      if (!Array.isArray(rows)) continue;
      const candles = rows.map((row: any[]) => ({
        time: Number(row[0]),
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5])
      }));
      return NextResponse.json({ symbol, interval: "1h", candles });
    } catch (error) {
      failures.push(`${host}: ${error instanceof Error ? error.message : "request failed"}`);
    }
  }
  return NextResponse.json({ error: "Chart providers unavailable", details: failures }, { status: 502 });
}
