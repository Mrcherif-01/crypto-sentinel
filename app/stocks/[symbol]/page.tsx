import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SiteNav from "@/components/SiteNav";
import StockDetail from "@/components/StockDetail";
import SiteFooter from "@/components/SiteFooter";
import { normalizeSymbol } from "@/lib/stocks";

const VALID = /^[A-Z0-9^][A-Z0-9.\-=^]{0,19}$/;

type Props = { params: Promise<{ symbol: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { symbol } = await params;
  let s = "";
  try {
    s = normalizeSymbol(symbol);
  } catch {}
  if (!VALID.test(s)) return { title: "Stock not found — Crypto Sentinel" };
  return {
    title: `${s} AI forecast — Crypto Sentinel`,
    description: `Live chart and an AI estimate of where ${s} could go next (up, down or stable), with checked reasons. Not financial advice.`,
    alternates: { canonical: `/stocks/${encodeURIComponent(s)}` },
  };
}

export default async function StockPage({ params }: Props) {
  const { symbol } = await params;
  let s = "";
  try {
    s = normalizeSymbol(symbol);
  } catch {
    notFound();
  }
  if (!VALID.test(s) || s.includes("..")) notFound();
  return (
    <main className="about-shell">
      <SiteNav />
      <div className="about-wrap">
        <StockDetail symbol={s} />
        <SiteFooter />
      </div>
    </main>
  );
}
