import { NextResponse } from "next/server";
import { fetchCryptoNews } from "@/lib/news";

export const dynamic = "force-dynamic";

export async function GET() {
  const items = await fetchCryptoNews(20);
  return NextResponse.json(
    { source: "Publisher RSS feeds", updatedAt: new Date().toISOString(), items },
    { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1200" } }
  );
}