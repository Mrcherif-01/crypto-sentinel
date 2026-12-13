import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ShieldAlert, ShieldCheck } from "lucide-react";
import StockSearch from "@/components/StockSearch";
import LandingTicker from "@/components/LandingTicker";
import SiteFooter from "@/components/SiteFooter";
import { CoinLabel, CryptoCard, LiveBoard, Reveal, TopMover, TrackCard } from "@/components/LandingLive";
import { DEFAULT_STOCKS } from "@/lib/stocks";

export const metadata: Metadata = {
  title: "Crypto Sentinel — Up, down or sideways? Crypto, stocks and AI forecasts",
  description: "Live crypto and worldwide stocks, with one clear AI forecast per stock (Gemini + Groq) and checked reasons. Not financial advice.",
  alternates: { canonical: "/" },
};

const CHIPS = [
  ["Apple", "AAPL"], ["NVIDIA", "NVDA"], ["LVMH", "MC.PA"], ["Toyota", "7203.T"], ["Tencent", "0700.HK"], ["ASML", "ASML.AS"],
] as const;

const STEPS = [
  ["Whole price history", "Every month since listing plus two years of daily prices: trend, 50/200-day averages, RSI, volatility, 52-week range."],
  ["Company story & news", "Its history from founding to today, condensed by AI, plus the last 90 days of headlines on plans, guidance and results."],
  ["Two AIs vote", "Gemini and Groq get the same evidence and answer on their own: up, down or stable, how sure, and why."],
  ["Every reason is checked", "Each number an AI quotes must exist in the real data. Invented numbers are caught and hidden from you."],
  ["One honest verdict", "Votes are weighted by confidence, disagreement lowers the score, and simple no-AI rules set the bar to beat."],
];

export default function Landing() {
  const markets = new Set(DEFAULT_STOCKS.map((s) => s.symbol.split(".")[1] ?? "US")).size;
  return (
    <main className="lp">
      <Reveal />
      {/* HERO: copy on the left, the 3D Bitcoin (fixed background) shows through the open right side */}
      <section className="lp-hero glass rv">
        <div className="lp-copy">
          <div className="lp-kicker"><i />Crypto + stocks · two AIs, one call</div>
          <h1>Up, down<br /><em>or sideways?</em></h1>
          <p className="lp-lede">
            Pick any company in the world. <b>Gemini and Groq</b> read its whole price history and this week&apos;s news, vote, and show their working.
            Every number they quote is checked against the real data. <b>The decision stays yours.</b>
          </p>
          <div className="lp-search"><StockSearch /></div>
          <div className="lp-chips">
            {CHIPS.map(([n, s]) => <Link key={s} href={"/stocks/" + encodeURIComponent(s)}>{n}</Link>)}
          </div>
          <div className="lp-fine"><ShieldCheck size={14} aria-hidden />AI estimates, not financial advice. Read the note at the bottom before you act.</div>
        </div>
        <div className="lp-coin-slot" aria-hidden={false}>
          <CoinLabel />
        </div>
        <div className="lp-strip">
          <div className="lp-stat"><b>2</b><span>AIs vote on every call</span><i /></div>
          <div className="lp-stat"><b>{DEFAULT_STOCKS.length}</b><span>featured stocks, {markets}+ markets</span><i /></div>
          <div className="lp-stat"><b>6</b><span>crypto pairs, live 24/7</span><i /></div>
          <div className="lp-stat"><b>100%</b><span>of quoted numbers checked</span><i /></div>
          <TopMover />
        </div>
      </section>

      <div className="lp-side">
        <CryptoCard />
        <TrackCard />
      </div>

      <LandingTicker />

      <section className="lp-block" aria-labelledby="board">
        <div className="lp-head rv">
          <div><div className="lp-kicker"><i />Live board</div><h2 id="board">The world&apos;s markets,<br />one board.</h2></div>
          <p>New York, Paris, Amsterdam, Tokyo, Hong Kong and more. Tap any company to open its chart and ask both AIs for a forecast. Not listed? The search finds every listed stock.</p>
        </div>
        <LiveBoard />
      </section>

      <section className="lp-block" aria-labelledby="how">
        <div className="lp-head rv">
          <div><div className="lp-kicker"><i />How a forecast is made</div><h2 id="how">Five steps,<br />10 to 40 seconds.</h2></div>
          <p>No black box. Each step is visible on the forecast itself: what was read, what each AI said, and which claims were thrown out.</p>
        </div>
        <ol className="lp-steps">
          {STEPS.map(([t, p], i) => (
            <li key={t} className="glass lp-step rv"><span className="lp-n">{String(i + 1).padStart(2, "0")}</span><h4>{t}</h4><p>{p}</p></li>
          ))}
        </ol>
      </section>

      <section className="lp-block" aria-labelledby="who">
        <div className="lp-head rv">
          <div><div className="lp-kicker"><i />Who it&apos;s for</div><h2 id="who">Plain words for beginners.<br />Levels for traders.</h2></div>
          <p>The same forecast, read two ways. Examples below show the format, not a live call.</p>
        </div>
        <div className="lp-trio">
          <article className="glass lp-aud rv">
            <div className="lp-who">For beginners</div>
            <h3>&ldquo;Will it go up or down, and why?&rdquo;</h3>
            <p>A verdict in plain words, a likely range, and a confidence that admits when it is close to a coin flip.</p>
            <div className="lp-demo"><div className="lp-bubble">Both AIs lean <b>up</b> over 3 months: sales are growing and the price sits above its long-term average. Confidence is moderate, so treat it as a lean, not a promise.</div></div>
          </article>
          <article className="glass lp-aud rv">
            <div className="lp-who">For traders</div>
            <h3>Levels, momentum, invalidation.</h3>
            <p>50/200-day averages, crosses, RSI, 52-week range, support and resistance, and what would prove the view wrong.</p>
            <div className="lp-demo lp-levels"><div><span>Resistance</span>R1 · R2</div><div><span>Support</span>S1 · S2</div><div><span>RSI (14)</span>with zone</div><div><span>Invalidated if</span>close below S2</div></div>
          </article>
          <article className="glass lp-aud rv">
            <div className="lp-who">No black box</div>
            <h3>See every vote.</h3>
            <p>Each AI&apos;s answer, which ones failed, the headlines they read, and every claim that did not match the data.</p>
            <div className="lp-demo lp-ballot"><div>Quoted price matches the data <i className="ok">kept</i></div><div>Number not found in the data <i className="no">hidden</i></div><div>AIs disagree <i className="ok">said so</i></div></div>
          </article>
        </div>
      </section>

      <section className="lp-risk rv" aria-label="Risk warning">
        <span className="lp-risk-ico"><ShieldAlert size={26} aria-hidden /></span>
        <div>
          <h3>The AI makes an estimate. The decision is yours.</h3>
          <p>Forecasts are produced automatically by AI models (Google Gemini and Groq) from public data. They can be wrong, sometimes badly. They are not financial advice and not a recommendation to buy, sell or hold anything. Never invest money you cannot afford to lose.</p>
        </div>
        <Link href="/track-record" className="cs-pill white">See the track record <ArrowUpRight size={16} /></Link>
      </section>

      <section className="lp-block lp-credits" id="credits" aria-labelledby="credits-title">
        <div className="lp-head rv"><div><div className="lp-kicker"><i />Credits</div><h2 id="credits-title">Who made what</h2></div></div>
        <div className="lp-trio">
          <article className="glass lp-aud rv"><h3>Forecast engine: Cherif</h3><p>The concept and design of the forecasting side are Cherif&apos;s: several AIs voting on one stock, evidence checked against real numbers, a verdict for beginners and a view for traders, the public track record, and speed first. The code was written with Claude (Anthropic&apos;s AI).</p></article>
          <article className="glass lp-aud rv"><h3>Crypto dashboard: Crypto Sentinel</h3><p>The crypto dashboard, portfolio, alerts and AI market desk are the original <a href="https://github.com/Mrcherif-01/crypto-sentinel" target="_blank" rel="noopener noreferrer">Crypto Sentinel</a> platform, which the stocks and forecast side extends.</p></article>
          <article className="glass lp-aud rv"><h3>Data & AI providers</h3><p>Stock prices and search: Yahoo Finance. Crypto prices: Binance. Company history: Wikipedia. Headlines: Google News and crypto publishers. AI: Google Gemini and Groq.</p></article>
        </div>
      </section>

      <SiteFooter />
    </main>
  );
}
