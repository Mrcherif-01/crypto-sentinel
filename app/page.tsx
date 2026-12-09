"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Activity, ArrowUpRight, BrainCircuit, RefreshCw, Search, ShieldCheck, Sparkles, TrendingUp, Newspaper, ExternalLink, Clock3 } from "lucide-react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Asset = {symbol:string;price:number;change24h:number;high24h:number;low24h:number;volume:number;quoteVolume:number;trades:number};
type News = {title:string;link:string;source:string;publishedAt:string|null;description:string;imageUrl?:string};
const money = (n:number) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:n>=100?2:n>=1?3:6}).format(n);
const compact = (n:number) => new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(n);
const shortName = (s:string) => s.replace("USDT","");

function TradingViewEmbed({script,config,height=420}:{script:string;config:Record<string,unknown>;height?:number}) {
  const host = useRef<HTMLDivElement>(null);
  const configText = JSON.stringify(config);
  useEffect(() => {
    if (!host.current) return;
    host.current.innerHTML = "";
    const container = document.createElement("div");
    container.className = "tradingview-widget-container__widget";
    container.style.width = "100%";
    container.style.height = "100%";
    const credit = document.createElement("div");
    credit.className = "tv-credit";
    const link = document.createElement("a");
    link.href = "https://www.tradingview.com/";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Powered by TradingView";
    credit.appendChild(link);
    const scriptEl = document.createElement("script");
    scriptEl.src = script;
    scriptEl.async = true;
    scriptEl.textContent = configText;
    host.current.append(container, credit, scriptEl);
    return () => { if (host.current) host.current.innerHTML = ""; };
  }, [script, configText]);
  return <div className="tv-embed" style={{height}} ref={host} />;
}

export default function Home() {
  const [assets,setAssets] = useState<Asset[]>([]);
  const [news,setNews] = useState<News[]>([]);
  const [selected,setSelected] = useState("BTCUSDT");
  const [candles,setCandles] = useState<{time:string;price:number}[]>([]);
  const [updated,setUpdated] = useState("");
  const [loading,setLoading] = useState(true);
  const [query,setQuery] = useState("");
  const [question,setQuestion] = useState("Give me a concise market overview and identify the main risks.");
  const [answer,setAnswer] = useState("");
  const [thinking,setThinking] = useState(false);
  const [error,setError] = useState("");
  const [newsFilter,setNewsFilter] = useState("All");

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/market",{cache:"no-store"});
      const data = await r.json();
      if(!r.ok) throw new Error(data.details?.join(" | ") || data.error || "Market feed unavailable");
      if(!Array.isArray(data.items) || data.items.length===0) throw new Error("Market feed returned no tracked assets");
      setAssets(data.items); setUpdated(data.updatedAt ?? ""); setError("");
    } catch(e) { setError(e instanceof Error?e.message:"Unable to load market data"); }
    finally { setLoading(false); }
  },[]);

  useEffect(() => { refresh(); const id=setInterval(refresh,20000); return ()=>clearInterval(id); },[refresh]);
  useEffect(() => {
    let active=true; setCandles([]);
    fetch("/api/klines?symbol="+encodeURIComponent(selected),{cache:"no-store"})
      .then(async r=>{const d=await r.json();if(!r.ok)throw new Error(d.error||"Chart unavailable");return d;})
      .then(d=>{if(active)setCandles((d.candles??[]).map((x:any)=>({time:new Date(x.time).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),price:Number(x.close)})));})
      .catch(()=>{if(active)setCandles([]);});
    return ()=>{active=false;};
  },[selected]);
  useEffect(() => {
    fetch("/api/news").then(r=>r.ok?r.json():null).then(d=>setNews(d?.items??[])).catch(()=>setNews([]));
  },[]);

  const active = assets.find(a=>a.symbol===selected);
  const filtered = useMemo(()=>assets.filter(a=>shortName(a.symbol).toLowerCase().includes(query.toLowerCase())),[assets,query]);
  const visibleNews = useMemo(()=>newsFilter==="All"?news:news.filter(n=>n.source===newsFilter),[news,newsFilter]);
  const totalVolume = assets.reduce((s,a)=>s+a.quoteVolume,0);
  const gainers = assets.filter(a=>a.change24h>0).length;
  const tvSymbol = "BINANCE:"+selected;

  async function analyze() {
    setThinking(true); setAnswer("");
    try {
      const r=await fetch("/api/ai",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question,assets,news:news.slice(0,6)})});
      const d=await r.json(); if(!r.ok) throw new Error(d.error||"AI analysis failed"); setAnswer(d.answer);
    } catch(e) {setAnswer(e instanceof Error?e.message:"AI analysis unavailable. Check GROQ_API_KEY in Vercel.");}
    finally {setThinking(false);}
  }

  return <main className="shell">
    <aside className="sidebar">
      <a className="brand" href="#"><span className="brand-mark"><ShieldCheck size={22}/></span><span>CRYPTO<span className="brand-accent">SENTINEL</span><small>MARKET INTELLIGENCE</small></span></a>
      <div className="nav-label">WORKSPACE</div>
      <a className="nav-item active" href="#overview"><Activity size={17}/> Overview</a>
      <a className="nav-item" href="#markets"><TrendingUp size={17}/> Markets</a>
      <a className="nav-item" href="#intelligence"><BrainCircuit size={17}/> AI Intelligence</a>
      <a className="nav-item" href="#news"><Newspaper size={17}/> News & Insights</a>
      <div className="sidebar-bottom"><div className="live-dot"/> SYSTEM OPERATIONAL <small>Market data · Binance / TradingView</small></div>
    </aside>
    <section className="main">
      <header className="topbar"><div><div className="eyebrow">LIVE — MARKET OVERVIEW</div><h1>Market overview</h1></div><div className="top-actions"><span className="live-pill"><i/> LIVE DATA</span><button className="icon-button" onClick={refresh} aria-label="Refresh"><RefreshCw size={17}/></button><span className="avatar">CS</span></div></header>
      {error&&<div className="notice">Market data connection issue: {error}. Retrying automatically.</div>}
      <section className="welcome" id="overview"><div><div className="eyebrow">YOUR MARKET, DECODED</div><h2>See the signal.<br/><span>Understand the risk.</span></h2><p>Real-time market intelligence with AI-assisted analysis, risk context and market-moving headlines.</p></div><div className="welcome-art"><div className="orb orb-one"/><div className="orb orb-two"/><div className="orb-core"><ShieldCheck size={42}/></div><div className="orbit-ring"/></div></section>
      <section className="stats-grid">
        <div className="stat-card"><div className="stat-label">TRACKED ASSETS <Activity size={16}/></div><div className="stat-value">{assets.length||"—"}<small> markets</small></div><div className="stat-foot">Top spot pairs tracked</div></div>
        <div className="stat-card"><div className="stat-label">24H QUOTE VOLUME <TrendingUp size={16}/></div><div className="stat-value">{assets.length? "$"+compact(totalVolume):"—"}</div><div className="stat-foot">Across tracked assets</div></div>
        <div className="stat-card"><div className="stat-label">POSITIVE MOMENTUM <ArrowUpRight size={16}/></div><div className="stat-value">{assets.length?gainers+"/"+assets.length:"—"}</div><div className="stat-foot">Assets up over 24 hours</div></div>
        <div className="stat-card"><div className="stat-label">RISK MONITOR <ShieldCheck size={16}/></div><div className="stat-value">Active</div><div className="stat-foot">Market conditions monitored</div></div>
      </section>
      <section className="content-grid" id="markets">
        <div className="panel chart-panel"><div className="panel-head"><div><div className="eyebrow">PRICE PERFORMANCE</div><h3>{shortName(selected)} <span className="muted">/ USDT</span></h3></div><select value={selected} onChange={e=>setSelected(e.target.value)}>{(assets.length?assets:[{symbol:"BTCUSDT"},{symbol:"ETHUSDT"},{symbol:"SOLUSDT"},{symbol:"BNBUSDT"},{symbol:"XRPUSDT"},{symbol:"ADAUSDT"}] as any[]).map(a=><option key={a.symbol} value={a.symbol}>{shortName(a.symbol)}</option>)}</select></div>
          <div className="price-line">{active?money(active.price):loading?"Loading…":"Unavailable"} {active&&<span className={active.change24h>=0?"positive":"negative"}>{active.change24h>=0?"+":""}{active.change24h.toFixed(2)}%</span>}</div>
          <div className="chart-wrap">{candles.length?<ResponsiveContainer width="100%" height="100%"><AreaChart data={candles}><defs><linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#62e6b5" stopOpacity={0.28}/><stop offset="100%" stopColor="#62e6b5" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#202b37" strokeDasharray="3 5" vertical={false}/><XAxis dataKey="time" tick={{fill:"#718094",fontSize:10}} axisLine={false} tickLine={false}/><YAxis domain={["auto","auto"]} orientation="right" tick={{fill:"#718094",fontSize:10}} axisLine={false} tickLine={false} width={64}/><Tooltip contentStyle={{background:"#101923",border:"1px solid #293747",borderRadius:10}} formatter={(v:any)=>money(Number(v))}/><Area type="monotone" dataKey="price" stroke="#62e6b5" strokeWidth={2} fill="url(#priceFill)" dot={false}/></AreaChart></ResponsiveContainer>:<div className="chart-empty">{loading?"Loading price history…":"Price history unavailable"}</div>}</div>
          <div className="chart-meta"><span>1H interval · Last 36 hours</span><span>Source: Binance Spot</span></div>
        </div>
        <div className="panel"><div className="panel-head"><div><div className="eyebrow">MARKET SNAPSHOT</div><h3>Asset watchlist</h3></div><span className="tiny-live">● LIVE</span></div><div className="searchbox"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find an asset..."/></div><div className="asset-list">{filtered.map(a=><button className={"asset-row "+(selected===a.symbol?"chosen":"")} key={a.symbol} onClick={()=>setSelected(a.symbol)}><span className={"coin-icon "+shortName(a.symbol).toLowerCase()}>{shortName(a.symbol).slice(0,1)}</span><span className="asset-name"><b>{shortName(a.symbol)}</b><small>{a.symbol}</small></span><span className="asset-price"><b>{money(a.price)}</b><small className={a.change24h>=0?"positive":"negative"}>{a.change24h>=0?"+":""}{a.change24h.toFixed(2)}%</small></span></button>)}</div>{!assets.length&&!loading&&<p className="muted">Waiting for market data provider…</p>}</div>
      </section>

      <section className="news-workspace" id="news">
        <div className="section-heading"><div><div className="eyebrow">NEWSROOM & MARKET CONTEXT</div><h2>News & market intelligence</h2><p>Editorial headlines, market breadth and visual context in one workspace.</p></div><span className="live-pill"><i/> LIVE FEEDS</span></div>
        <div className="news-layout">
          <div className="news-column">
            <div className="panel news-feed-panel">
              <div className="panel-head"><div><div className="eyebrow">EDITORIAL DESK</div><h3><Newspaper size={18}/> Latest crypto headlines</h3></div><span className="news-count">{news.length} stories</span></div>
              <div className="news-filters">{["All",...Array.from(new Set(news.map(n=>n.source)))].map(source=><button key={source} className={newsFilter===source?"selected":""} onClick={()=>setNewsFilter(source)}>{source}</button>)}</div>
              <div className="editorial-list">
                {visibleNews.length?visibleNews.slice(0,8).map((n,i)=><a className={"editorial-card "+(i===0?"featured":"")} key={n.link+i} href={n.link} target="_blank" rel="noreferrer">
                  {n.imageUrl?<div className="editorial-image" style={{backgroundImage:"linear-gradient(180deg,transparent 30%,rgba(5,10,15,.75)),url('"+n.imageUrl.replace(/'/g,"%27")+"')"}}/>:<div className="editorial-image editorial-image-fallback"><Newspaper size={28}/><span>CRYPTO BRIEFING</span></div>}
                  <div className="editorial-copy"><div className="editorial-meta"><span>{n.source}</span><span><Clock3 size={12}/>{n.publishedAt?new Date(n.publishedAt).toLocaleString():"Recent"}</span></div><h4>{n.title}</h4>{n.description&&<p>{n.description}</p>}<span className="read-story">Read full story <ExternalLink size={12}/></span></div>
                </a>):<div className="news-empty">No stories available from the selected feed. Try another source or refresh later.</div>}
              </div>
            </div>
            <div className="panel tv-news-panel"><div className="panel-head"><div><div className="eyebrow">GLOBAL MARKET COVERAGE</div><h3>TradingView news stream</h3></div><span className="tv-label">TRADINGVIEW</span></div><TradingViewEmbed script="https://s3.tradingview.com/external-embedding/embed-widget-timeline.js" height={510} config={{feedMode:"market",market:"crypto",isTransparent:true,displayMode:"regular",width:"100%",height:"510",colorTheme:"dark",locale:"en"}}/></div>
          </div>
          <div className="insights-column">
            <div className="panel tv-chart-panel"><div className="panel-head"><div><div className="eyebrow">PRO-GRADE CHARTING</div><h3>{shortName(selected)} market chart</h3></div><span className="tv-label">TRADINGVIEW</span></div><TradingViewEmbed script="https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js" height={440} config={{autosize:true,symbol:tvSymbol,interval:"60",timezone:"Etc/UTC",theme:"dark",style:"1",locale:"en",backgroundColor:"#101923",gridColor:"rgba(132,146,164,0.08)",hide_top_toolbar:false,hide_legend:false,allow_symbol_change:true,save_image:false,calendar:false,support_host:"https://www.tradingview.com"}}/></div>
            <div className="panel heatmap-panel"><div className="panel-head"><div><div className="eyebrow">MARKET BREADTH</div><h3>Crypto heatmap</h3></div><span className="tv-label">TRADINGVIEW</span></div><p className="panel-desc">Compare market leaders and laggards by market capitalization and daily performance.</p><TradingViewEmbed script="https://s3.tradingview.com/external-embedding/embed-widget-crypto-coins-heatmap.js" height={390} config={{dataSource:"Crypto",blockSize:"market_cap_calc",blockColor:"change",locale:"en",symbolUrl:"",colorTheme:"dark",hasTopBar:false,isTransparent:true,showSymbolLogo:true,showCurrency:true,width:"100%",height:"390"}}/></div>
          </div>
        </div>
      </section>

      <section className="content-grid lower-grid" id="intelligence">
        <div className="panel ai-panel"><div className="panel-head"><div><div className="eyebrow">AI MARKET ANALYSIS</div><h3><Sparkles size={18}/> Sentinel AI</h3></div><span className="ai-tag">GROQ POWERED</span></div><p className="panel-desc">Ask for an evidence-aware market briefing using live tracked prices and recent headlines when available.</p><textarea value={question} onChange={e=>setQuestion(e.target.value)} rows={3} placeholder="Ask about market conditions, risk or scenarios…"/><button className="primary-button" onClick={analyze} disabled={thinking||!question.trim()}>{thinking?<><RefreshCw className="spin" size={16}/> Analyzing…</>:<><BrainCircuit size={16}/> Analyze market</>}</button>{answer&&<div className="ai-answer"><b>ANALYSIS</b><p>{answer}</p></div>}</div>
        <div className="panel"><div className="panel-head"><div><div className="eyebrow">SENTINEL INTELLIGENCE</div><h3><Activity size={18}/> Market pulse</h3></div><span className="tiny-live">● LIVE</span></div><div className="pulse-grid"><div><span>Tracked markets</span><b>{assets.length||"—"}</b></div><div><span>Gainers</span><b className="positive">{assets.length?gainers:"—"}</b></div><div><span>Losers</span><b className="negative">{assets.length?assets.length-gainers:"—"}</b></div><div><span>24h volume</span><b>{assets.length?"$"+compact(totalVolume):"—"}</b></div></div><p className="pulse-note">Snapshot based on the Binance Spot pairs monitored above. Market conditions can change quickly.</p></div>
      </section>
      <footer><span>CRYPTO SENTINEL © {new Date().getFullYear()}</span><span>Market data: Binance Spot · Charts and widgets: TradingView</span><span>{updated?"Updated "+new Date(updated).toLocaleTimeString():"Connecting to market feed…"}</span></footer>
    </section>
  </main>;
}
