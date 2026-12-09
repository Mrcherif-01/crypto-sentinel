import { NextResponse } from "next/server";
import { SYMBOLS } from "@/lib/market";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const response = await fetch("https://api.binance.com/api/v3/ticker/24hr", {
      next: { revalidate: 15 },
      signal: AbortSignal.timeout(10000)
    });
    if (!response.ok) throw new Error("Market data provider unavailable");
    const all = await response.json();
    const items = all.filter((item: {symbol:string}) => (SYMBOLS as readonly string[]).includes(item.symbol))
      .map((item: any) => ({
        symbol: item.symbol,
        price: Number(item.lastPrice),
        change24h: Number(item.priceChangePercent),
        high24h: Number(item.highPrice),
        low24h: Number(item.lowPrice),
        volume: Number(item.volume),
        quoteVolume: Number(item.quoteVolume),
        trades: Number(item.count)
      }));
    return NextResponse.json({updatedAt:new Date().toISOString(),items}, {
      headers: {"Cache-Control":"public, s-maxage=15, stale-while-revalidate=30"}
    });
  } catch (error) {
    return NextResponse.json({error:"Unable to load live market data",details:error instanceof Error?error.message:"Unknown error"}, {status:502});
  }
}