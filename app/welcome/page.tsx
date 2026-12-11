import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, BadgeCheck, Bitcoin, BrainCircuit, ChartCandlestick, Gauge, Globe2, GraduationCap, History, LineChart, Newspaper, Scale, ShieldCheck, Sparkles, Timer, Wallet } from "lucide-react";
import SiteNav from "@/components/SiteNav";
import MarketBackdrop from "@/components/MarketBackdrop";
import HeroChart from "@/components/HeroChart";
import LandingTicker from "@/components/LandingTicker";
import StockSearch from "@/components/StockSearch";
import RiskNotice from "@/components/RiskNotice";
import SiteFooter from "@/components/SiteFooter";
import { DEFAULT_STOCKS } from "@/lib/stocks";

const steps = [
  { icon: History, title: "Whole price history", text: "Every month since the stock was listed, plus two years of daily prices: trend, 50/200-day averages, RSI, volatility, 52-week range." },
  { icon: Newspaper, title: "Company story & news", text: "The company's history from founding to today, condensed by AI, plus the last 90 days of headlines about plans, guidance and results." },
  { icon: BrainCircuit, title: "Two AIs vote", text: "Google Gemini and Groq get the same evidence and answer independently: up, down or stable, how confident, and why." },
  { icon: BadgeCheck, title: "Every reason is checked", text: "Each number an AI quotes must exist in the real data we gave it. Invented numbers are caught and hidden." },
  { icon: Scale, title: "Honest verdict", text: "Votes are weighted by confidence, disagreement lowers the score, and simple rules on the same stock set the bar to beat." },
];

const features = [
  { icon: Globe2, title: "Any stock in the world", text: "New York, Paris, Frankfurt, London, Tokyo, Hong Kong, Mumbai, Toronto, São Paulo, Sydney… search by name or ticker." },
  { icon: Sparkles, title: "One click, one forecast", text: "Open a stock, press Forecast. No wall of numbers: one verdict, one range, the reasons, the risks." },
  { icon: GraduationCap, title: "Clear for beginners", text: "Two or three plain sentences: what the AIs expect and why, with no jargon." },
  { icon: ChartCandlestick, title: "Serious for traders", text: "Trend, golden/death cross, RSI, support and resistance, volume, and what would prove the view wrong." },
  { icon: Gauge, title: "Track record check", text: "How often simple rules would have called this stock right in the past, so you can judge the AI against a baseline." },
  { icon: Timer, title: "Fast", text: "Each AI gets a strict time limit, slow ones are skipped, and a stock already forecast today opens instantly." },
  { icon: Bitcoin, title: "Live crypto dashboard", text: "BTC, ETH, SOL, BNB, XRP and ADA live from Binance, technical indicators, news sentiment and a multi-agent AI desk." },
  { icon: Wallet, title: "Portfolio & alerts", text: "Track holdings, profit and loss, concentration risk and price alerts, in your browser or synced to your account." },
];

export const metadata: Metadata = {
  title: "Crypto Sentinel — Crypto, stocks and AI forecasts",
  description: "Live crypto and worldwide stocks, with one clear AI forecast per stock (Gemini + Groq) and checked reasons. Not financial advice.",
  alternates: { canonical: "/welcome" },
};

export default function Landing() {
  const markets = new Set(DEFAULT_STOCKS.map((s) => s.symbol.split(".")[1] ?? "US")).size;
  return (
    <main className="about-shell ms-landing">
      <MarketBackdrop />
      <SiteNav />
      <div className="about-wrap">
        <section className="ms-hero">
          <div className="ms-hero-copy">
            <div className="about-kicker"><span /> CRYPTO + STOCKS · AI FORECAST ENGINE</div>
            <h1>Every market.<br /><em>One clear forecast.</em></h1>
            <p>
              Live crypto and stocks from every major exchange, in one workspace. Pick any company and two AIs, Gemini and Groq, read its whole history, its story and
              its latest news, then tell you if it is more likely to go <b className="positive">up</b>, <b className="negative">down</b> or <b className="ms-amber">stay stable</b>, and exactly why.
            </p>
            <div className="ms-hero-search"><StockSearch /></div>
            <div className="about-hero-actions">
              <Link href="/stocks">Forecast a stock <ArrowUpRight size={16} /></Link>
              <Link href="/" className="secondary">Open the crypto dashboard</Link>
            </div>
            <div className="about-proof">
              <span><b>2</b> AIs vote on every forecast</span>
              <span><b>{DEFAULT_STOCKS.length}</b> featured stocks, {markets}+ markets</span>
              <span><b>100%</b> of quoted numbers checked</span>
            </div>
          </div>
          <HeroChart />
        </section>

        <LandingTicker />

        <section className="ms-section" aria-labelledby="how">
          <div className="about-section-head"><div><div className="eyebrow">HOW A FORECAST IS MADE</div><h2 id="how">From raw data to one honest answer</h2></div><span>5 STEPS · 10–40 SECONDS</span></div>
          <ol className="ms-steps-grid">
            {steps.map((s, i) => (
              <li key={s.title} className="ms-step-card" style={{ animationDelay: `${i * 0.12}s` }}>
                <span className="ms-step-n">{String(i + 1).padStart(2, "0")}</span>
                <s.icon size={22} aria-hidden />
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="ms-section" aria-labelledby="features">
          <div className="about-section-head"><div><div className="eyebrow">WHY CRYPTO SENTINEL</div><h2 id="features">Built for the first-time investor and the day trader</h2></div><span>08 / CAPABILITIES</span></div>
          <div className="about-feature-grid">
            {features.map((f, i) => (
              <article className="about-feature-card" key={f.title}>
                <div className="about-feature-top"><span>{String(i + 1).padStart(2, "0")}</span><f.icon size={20} aria-hidden /></div>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="ms-duo" aria-label="Two audiences">
          <div className="panel ms-duo-card">
            <div className="eyebrow">FOR BEGINNERS</div>
            <h3>&ldquo;Will it go up or down, and why?&rdquo;</h3>
            <p>A verdict in plain words, a price range, a confidence level that admits when it is close to a coin flip, and the best and worst case.</p>
          </div>
          <div className="panel ms-duo-card">
            <div className="eyebrow">FOR TRADERS</div>
            <h3>Levels, momentum, invalidation.</h3>
            <p>50/200-day averages, crosses, RSI, 52-week range, volume trend, AI support and resistance, the normal ±1σ swing on the chart, and a rules backtest on the same stock.</p>
          </div>
          <div className="panel ms-duo-card">
            <div className="eyebrow">NO BLACK BOX</div>
            <h3>See every vote.</h3>
            <p>Each AI&apos;s answer, which ones failed, which claims were hidden, the headlines they read and the sources. When the AIs disagree, the page says so.</p>
          </div>
        </section>

        <section className="ms-cta panel">
          <div>
            <div className="eyebrow">TRY IT NOW · FREE</div>
            <h2>Pick a stock. Press Forecast.</h2>
            <p>Apple, LVMH, Toyota, Tencent, ASML, Reliance… or any ticker you know.</p>
          </div>
          <div className="ms-cta-chips">
            {DEFAULT_STOCKS.slice(0, 10).map((s) => <Link key={s.symbol} href={"/stocks/" + encodeURIComponent(s.symbol)}><LineChart size={12} aria-hidden /> {s.name}</Link>)}
          </div>
        </section>

        <section className="ms-section ms-credits" id="credits" aria-labelledby="credits-title">
          <div className="about-section-head"><div><div className="eyebrow">CREDITS</div><h2 id="credits-title">Who made what</h2></div><ShieldCheck size={20} aria-hidden /></div>
          <div className="ms-credit-grid">
            <article className="panel">
              <h3>Forecast engine: Cherif</h3>
              <p>The concept and design of the forecasting side are Cherif&apos;s: several AIs voting on one stock, evidence checked against real numbers, a verdict for beginners and a view for traders, the track-record check, and speed first. The code was written with Claude (Anthropic&apos;s AI) under Cherif&apos;s direction.</p>
            </article>
            <article className="panel">
              <h3>Crypto dashboard: Crypto Sentinel</h3>
              <p>The crypto dashboard, portfolio, alerts and AI market desk are the original <a href="https://github.com/Mrcherif-01/crypto-sentinel" target="_blank" rel="noopener noreferrer">Crypto Sentinel</a> platform, which the stocks and forecast side now extends.</p>
            </article>
            <article className="panel">
              <h3>Data & AI providers</h3>
              <p>Stock prices and search: Yahoo Finance. Crypto prices: Binance. Company history: Wikipedia. Headlines: Google News and crypto publishers. AI: Google Gemini and Groq.</p>
            </article>
          </div>
        </section>

        <RiskNotice variant="banner" />
        <SiteFooter />
      </div>
    </main>
  );
}
