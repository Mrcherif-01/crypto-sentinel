import Link from "next/link";
import SiteNav from "@/components/SiteNav";
import { Activity, ShieldCheck, TrendingUp, Newspaper, BrainCircuit, Wallet, BellRing, ArrowUpRight, ChartNoAxesCombined, Radar, GitBranch, CircleGauge } from "lucide-react";

const features=[
 {n:"01",icon:Activity,title:"Live market monitoring",desc:"Follow selected Binance Spot pairs with live prices, 24-hour movement, volume, highs and lows. Refreshes automatically.",tags:["Binance Spot","20-second refresh"]},
 {n:"02",icon:ChartNoAxesCombined,title:"Technical analysis",desc:"Explore hourly price history and calculated indicators including RSI, EMA, MACD and Bollinger Bands.",tags:["Hourly candles","Indicator toolkit"]},
 {n:"03",icon:Radar,title:"Market event intelligence",desc:"Surface selected market-moving headlines and price anomalies using transparent keyword and threshold rules.",tags:["News signals","±3% move flags"]},
 {n:"04",icon:Newspaper,title:"News & sentiment",desc:"Read aggregated crypto headlines, publisher context and a simple keyword-based tone snapshot.",tags:["RSS sources","Publisher links"]},
 {n:"05",icon:BrainCircuit,title:"AI multi-agent analysis",desc:"Ask Sentinel for a coordinated briefing from market, news, risk and scenario perspectives using the current supplied context.",tags:["Groq-powered","4 specialist roles"]},
 {n:"06",icon:Wallet,title:"Portfolio & risk workspace",desc:"Enter holdings and average entry prices to estimate market value, cost basis, unrealized P&L and concentration.",tags:["Guest local storage","Optional cloud sync"]},
 {n:"07",icon:BellRing,title:"Price alerts",desc:"Set above/below thresholds for tracked assets. Alerts are evaluated while the dashboard is open and market data refreshes.",tags:["Threshold alerts","In-app triggers"]},
 {n:"08",icon:GitBranch,title:"What-if scenarios",desc:"Explore uniform hypothetical market moves and see the indicative effect on entered holdings.",tags:["Scenario slider","Illustrative only"]}
];

export default function AboutPage(){
 return <main className="about-shell"><SiteNav/>
  <div className="about-wrap">
   <section className="about-hero">
    <div className="about-hero-copy"><div className="about-kicker"><span/> CRYPTO MARKET INTELLIGENCE PLATFORM</div>
     <h1>See the market.<br/><em>Understand the signal.</em></h1>
     <p>Crypto Sentinel brings live market data, technical context, news signals, portfolio visibility and AI-assisted analysis into one focused workspace.</p>
     <div className="about-hero-actions"><Link href="/">Open live dashboard <ArrowUpRight size={16}/></Link><Link href="#features" className="secondary">Explore capabilities</Link></div>
     <div className="about-proof"><span><b>06</b> tracked spot assets</span><span><b>04</b> AI analyst roles</span><span><b>01</b> unified workspace</span></div>
    </div>
    <div className="about-hero-visual"><img src="/sentinel-platform.svg" alt="3D-inspired Crypto Sentinel dashboard and mobile portfolio illustration"/><div className="about-float-chip chip-top"><span/> LIVE MARKET CONTEXT</div><div className="about-float-chip chip-bottom">AI · RISK · SIGNALS</div></div>
   </section>
   <section className="about-manifesto"><div><div className="eyebrow">BUILT FOR CLARITY</div><h2>One workspace.<br/><span>Multiple market lenses.</span></h2></div><p>Crypto markets move quickly. Sentinel is designed to bring different evidence streams together so users can inspect what is happening, understand the context and test possible outcomes — without treating any single indicator as a prediction.</p></section>
   <section className="about-feature-section" id="features"><div className="about-section-head"><div><div className="eyebrow">PLATFORM CAPABILITIES</div><h2>What you can do with Sentinel</h2></div><span>01 — 08 / MODULES</span></div>
    <div className="about-feature-grid">{features.map((f)=><article className="about-feature-card" key={f.n}><div className="about-feature-top"><span>{f.n}</span><f.icon size={20}/></div><h3>{f.title}</h3><p>{f.desc}</p><div className="about-tags">{f.tags.map(t=><span key={t}>{t}</span>)}</div></article>)}</div>
   </section>
   <section className="about-product-showcase"><div className="about-section-head"><div><div className="eyebrow">INSIDE THE WORKSPACE</div><h2>From raw data to usable context</h2></div><span>PRODUCT PREVIEW</span></div>
    <div className="about-mockup-grid">
     <article className="about-mockup mockup-wide"><div className="mockup-window"><div className="mockup-top"><i/><i/><i/><span>MARKET OVERVIEW / LIVE</span></div><div className="mockup-body"><div className="mockup-sidebar"><b>CS</b><span>OVERVIEW</span><span>MARKETS</span><span>TECHNICAL</span><span>NEWS</span></div><div className="mockup-content"><div className="mockup-stats"><div><small>BTC / USD</small><b>$96,420</b><em>+2.8%</em></div><div><small>MARKET BREADTH</small><b>4 / 6</b><em>Tracked gainers</em></div><div><small>RISK MONITOR</small><b>ACTIVE</b><em>Signals detected</em></div></div><div className="mockup-chart"><div className="mockup-chart-grid"/><svg viewBox="0 0 600 150" preserveAspectRatio="none"><path d="M0 120L45 103L85 111L130 75L170 90L210 61L260 77L305 44L355 59L405 31L460 47L510 19L560 30L600 7" fill="none" stroke="#69e6b5" strokeWidth="3"/></svg></div><div className="mockup-bottom"><span>MARKET SIGNALS</span><span>PORTFOLIO RISK</span><span>AI BRIEFING</span></div></div></div></div></article>
     <article className="about-mockup mockup-phone"><div className="phone-shell"><div className="phone-notch"/><small>MY ASSETS</small><b>Portfolio overview</b><div className="phone-value">$12,840.56</div><em>+4.26% this week</em><div className="phone-chart"><svg viewBox="0 0 180 65"><path d="M0 53L22 42L40 48L62 26L84 34L106 18L128 26L150 10L180 16" fill="none" stroke="#6ce8b5" strokeWidth="3"/></svg></div>{["BTC","ETH","SOL"].map((x,i)=><div className="phone-row" key={x}><span>{x}</span><b>{["$7,250","$3,890","$1,700"][i]}</b></div>)}</div></article>
    </div>
    <p className="about-caption">Illustrative interface mockups for orientation. Figures shown in these mockups are design examples, not live account balances.</p>
   </section>
   <section className="about-video-section"><div className="about-section-head"><div><div className="eyebrow">WATCH & LEARN</div><h2>Real market education videos</h2><p>Third-party educational videos embedded from their original YouTube publishers — not Crypto Sentinel product demos.</p></div><a href="https://www.youtube.com/@TradingView" target="_blank" rel="noreferrer">TradingView channel <ArrowUpRight size={14}/></a></div>
    <div className="about-video-grid"><article><div className="about-video-frame"><iframe src="https://www.youtube-nocookie.com/embed/x9-2Nq8adek?rel=0" title="The Technical Analysis Essentials with TradingView" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div><div className="about-video-meta"><span>TRADINGVIEW · OFFICIAL</span><b>The Technical Analysis Essentials</b><p>Market structure, support and resistance, trend lines, indicators and chart tools.</p></div></article>
     <article><div className="about-video-frame"><iframe src="https://www.youtube-nocookie.com/embed/BHwoN7VPrBE?rel=0" title="Technical Analysis Series - Market Structure by CryptoCred" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/></div><div className="about-video-meta"><span>CRYPTOCRED · EDUCATIONAL</span><b>Technical Analysis: Market Structure</b><p>A long-form lesson covering swing structure, breaks, continuation and reversals.</p></div></article></div>
   </section>
   <section className="about-architecture"><div className="about-section-head"><div><div className="eyebrow">HOW THE PLATFORM WORKS</div><h2>Connected sources. Clear boundaries.</h2></div></div><div className="about-flow"><div><span>01</span><b>Market data</b><small>Binance Spot API</small></div><i>→</i><div><span>02</span><b>Context layer</b><small>Indicators · RSS · rules</small></div><i>→</i><div><span>03</span><b>Analysis</b><small>Groq multi-agent workflow</small></div><i>→</i><div><span>04</span><b>Workspace</b><small>Charts · alerts · portfolio</small></div></div></section>
   <section className="about-disclosure"><ShieldCheck size={19}/><p><b>Important boundaries</b> — Crypto Sentinel is an informational market intelligence workspace, not an exchange, broker or automated trading system. Headline sentiment and event detection use simple rules; portfolio and scenario outputs are estimates; alerts are evaluated while the app is open. AI analysis is based on context supplied to it and may be incomplete. Nothing here is investment advice.</p></section>
   <footer className="about-footer"><span>CRYPTO SENTINEL © {new Date().getFullYear()}</span><Link href="/">Return to dashboard <ArrowUpRight size={13}/></Link></footer>
  </div>
 </main>;
}
