import type { Metadata } from "next";
import SiteNav from "@/components/SiteNav";
import StockSearch from "@/components/StockSearch";
import StockGrid from "@/components/StockGrid";
import RiskNotice from "@/components/RiskNotice";
import SiteFooter from "@/components/SiteFooter";
import { SYMBOL_HELP } from "@/lib/stocks";

export const metadata: Metadata = {
  title: "Stocks & AI forecast — Crypto Sentinel",
  description: "Search any listed stock in the world and get one clear AI forecast: up, down or stable, with checked reasons.",
  alternates: { canonical: "/stocks" },
};

export default function StocksPage() {
  return (
    <main className="about-shell">
      <SiteNav />
      <div className="about-wrap">
        <section className="ms-stocks-hero">
          <div className="about-kicker"><span /> STOCKS · WORLDWIDE · AI FORECAST</div>
          <h1>Any stock. <em>One clear forecast.</em></h1>
          <p>Search a company, open it, press <b>Forecast</b>. Gemini and Groq read its whole history and tell you if it is more likely to go up, down or stay stable, and exactly why.</p>
          <StockSearch autoFocus />
          <p className="ms-help">{SYMBOL_HELP}</p>
        </section>
        <StockGrid />
        <RiskNotice />
        <SiteFooter />
      </div>
    </main>
  );
}
