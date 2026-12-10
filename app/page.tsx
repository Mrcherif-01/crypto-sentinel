"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import SiteNav from "@/components/SiteNav";
import { Activity, ArrowUpRight, BrainCircuit, RefreshCw, Search, ShieldCheck, Sparkles, TrendingUp, Newspaper, ExternalLink, Clock3, UserRound, LogOut, Mail, LockKeyhole, X, Wallet, MessageCircle, Send, Maximize2, Minimize2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type Asset = {symbol:string;price:number;change24h:number;high24h:number;low24h:number;volume:number;quoteVolume:number;trades:number};
type News = {title:string;link:string;source:string;publishedAt:string|null;description:string;imageUrl?:string};
type BriefReport = { executiveSummary:string; marketSignals:{title:string;detail:string;direction:"positive"|"negative"|"neutral";evidence:string}[]; newsInsights:{headline:string;source:string;impact:string;link:string;confidence:"low"|"medium"|"high"}[]; portfolioReadout:{symbol:string;observation:string;watchpoint:string}[]; scenarios:{name:string;trigger:string;implication:string;invalidation:string}[]; limitations:string[]; };
const money = (n:number) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:n>=100?2:n>=1?3:6}).format(n);
const compact = (n:number) => new Intl.NumberFormat("en-US",{notation:"compact",maximumFractionDigits:1}).format(n);
const shortName = (s:string) => s.replace("USDT","");

function GoogleMark(){return <svg width="17" height="17" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.74 7.18l7.73 6C44.43 37.99 46.98 31.8 46.98 24.55z"/><path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.89 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>;}

function TradingViewEmbed({script,config,height=420}:{script:string;config:Record<string,unknown>;height?:number}) {
  const host = useRef<HTMLDivElement>(null);
  const configText = JSON.stringify(config);
  useEffect(() => {
    const target = host.current;
    if (!target) return;
    target.innerHTML = "";
    // TradingView's embed loader expects the standard outer container,
    // not only the inner widget placeholder.
    const wrapper = document.createElement("div");
    wrapper.className = "tradingview-widget-container";
    wrapper.style.width = "100%";
    wrapper.style.height = "100%";
    wrapper.style.overflow = "hidden";
    const widget = document.createElement("div");
    widget.className = "tradingview-widget-container__widget";
    widget.style.width = "100%";
    widget.style.height = "calc(100% - 28px)";
    const credit = document.createElement("div");
    credit.className = "tv-credit";
    const link = document.createElement("a");
    link.href = "https://www.tradingview.com/";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = "Powered by TradingView";
    credit.appendChild(link);
    const scriptEl = document.createElement("script");
    scriptEl.type = "text/javascript";
    scriptEl.src = script;
    scriptEl.async = true;
    scriptEl.text = configText;
    wrapper.append(widget, credit, scriptEl);
    target.appendChild(wrapper);
    return () => { target.innerHTML = ""; };
  }, [script, configText]);
  return <div className="tv-embed" style={{height,width:"100%",minWidth:0}} ref={host} />;
}

export default function Home() {
  const [assets,setAssets] = useState<Asset[]>([]);
  const [session,setSession] = useState<any>(null);
  const [authOpen,setAuthOpen] = useState(false);
  const [authMode,setAuthMode] = useState<"signin"|"signup">("signin");
  const [authEmail,setAuthEmail] = useState("");
  const [authPassword,setAuthPassword] = useState("");
  const [authBusy,setAuthBusy] = useState(false);
  const [authMessage,setAuthMessage] = useState("");
  const [workspaceReady,setWorkspaceReady] = useState(false);
  const [news,setNews] = useState<News[]>([]);
  const [selected,setSelected] = useState("BTCUSDT");
  const [candles,setCandles] = useState<{time:string;price:number}[]>([]);
  const [updated,setUpdated] = useState("");
  const [loading,setLoading] = useState(true);
  const [query,setQuery] = useState("");
  const [question,setQuestion] = useState("Give me a concise market overview and identify the main risks.");
  const [answer,setAnswer] = useState("");
  const [thinking,setThinking] = useState(false);
  const [chatOpen,setChatOpen] = useState(false);
  const [aiDepth,setAiDepth] = useState(false);
  const [error,setError] = useState("");
  const [newsFilter,setNewsFilter] = useState("All");
  const [sentimentFilter,setSentimentFilter] = useState("All");
  const [sentimentQuery,setSentimentQuery] = useState("");
  const [portfolio,setPortfolio] = useState<{symbol:string;quantity:number;avgPrice:number}[]>([]);
  const [portfolioSymbol,setPortfolioSymbol] = useState("BTCUSDT");
  const [portfolioQty,setPortfolioQty] = useState("0.01");
  const [portfolioCost,setPortfolioCost] = useState("");
  const [alerts,setAlerts] = useState<{id:string;symbol:string;direction:"above"|"below";price:number;active:boolean;triggered:boolean}[]>([]);
  const [alertSymbol,setAlertSymbol] = useState("BTCUSDT");
  const [alertDirection,setAlertDirection] = useState<"above"|"below">("above");
  const [alertPrice,setAlertPrice] = useState("");
  const [alertEvents,setAlertEvents] = useState<string[]>([]);
  const [scenarioMove,setScenarioMove] = useState(10);
  const [brief,setBrief] = useState<BriefReport|null>(null);
  const [briefTab,setBriefTab] = useState<"overview"|"signals"|"portfolio"|"scenarios">("overview");
  const [briefBusy,setBriefBusy] = useState(false);
  const [briefError,setBriefError] = useState("");
  const [activeTab,setActiveTab] = useState<"market"|"analysis"|"news"|"portfolio">("market");
  const [mobileMenuOpen,setMobileMenuOpen] = useState(false);
  const [activityHistory,setActivityHistory] = useState<{id:string;type:string;detail:string;createdAt:string}[]>([]);
  const [aiHistory,setAiHistory] = useState<{question:string;answer:string;createdAt:string}[]>([]);
  const [historyOpen,setHistoryOpen] = useState(false);
  const selectedInitialized = useRef(false);
  const recordActivity = useCallback((type:string,detail:string) => {
    const entry={id:crypto.randomUUID(),type,detail,createdAt:new Date().toISOString()};
    setActivityHistory(current=>[entry,...current].slice(0,100));
    if(!session?.user?.id){try{const old=JSON.parse(localStorage.getItem("cs-activity-v1:guest")||"[]");localStorage.setItem("cs-activity-v1:guest",JSON.stringify([entry,...old].slice(0,100)));}catch{}}
  },[session?.user?.id]);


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

  useEffect(()=>{if(!workspaceReady)return;if(!selectedInitialized.current){selectedInitialized.current=true;return;}recordActivity("market","Viewed "+shortName(selected));},[selected,workspaceReady,recordActivity]);

  useEffect(() => {
    if(!supabase) return;
    let mounted = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setWorkspaceReady(false);
      setAuthMessage("");
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setAuthMessage("Could not restore your session. Please sign in again.");
      setSession((current: typeof data.session) => current ?? data.session);
    }).catch(() => {
      if (mounted) setAuthMessage("Could not restore your session. Please refresh and sign in again.");
    });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    let cancelled=false;
    async function loadWorkspace(){
      setWorkspaceReady(false);setPortfolio([]);setAlerts([]);setActivityHistory([]);setAiHistory([]);
      if(session?.user?.id && supabase){
        const {data,error}=await supabase.from("user_workspace").select("portfolio,alerts,selected_asset,activity_history,ai_history").eq("user_id",session.user.id).maybeSingle();
        if(cancelled)return;
        if(!error&&data){
          setPortfolio(Array.isArray(data.portfolio)?data.portfolio:[]);
          setAlerts(Array.isArray(data.alerts)?data.alerts:[]);
          setActivityHistory(Array.isArray(data.activity_history)?data.activity_history:[]);
          setAiHistory(Array.isArray(data.ai_history)?data.ai_history:[]);
          if(typeof data.selected_asset==="string"&&data.selected_asset)setSelected(data.selected_asset);
        }else if(!error&&!data){
          try{
            const savedPortfolio=JSON.parse(localStorage.getItem("cs-portfolio-v1:guest")||"[]");
            const savedAlerts=JSON.parse(localStorage.getItem("cs-alerts-v1:guest")||"[]");
            const savedActivity=JSON.parse(localStorage.getItem("cs-activity-v1:guest")||"[]");
            const initial={user_id:session.user.id,portfolio:Array.isArray(savedPortfolio)?savedPortfolio:[],alerts:Array.isArray(savedAlerts)?savedAlerts:[],selected_asset:selected,activity_history:Array.isArray(savedActivity)?savedActivity:[],ai_history:[],updated_at:new Date().toISOString()};
            const {error:saveError}=await supabase.from("user_workspace").upsert(initial,{onConflict:"user_id"});
            if(cancelled)return;
            if(!saveError){setPortfolio(initial.portfolio);setAlerts(initial.alerts);setActivityHistory(initial.activity_history);setAuthMessage("Your local workspace has been transferred to your cloud account.");}
            else setAuthMessage("Could not migrate your local workspace. Check the Supabase schema and RLS policies.");
          }catch{setAuthMessage("Could not read the local workspace for migration.");}
        }else if(error)setAuthMessage("Cloud workspace is not ready. Run the updated supabase/schema.sql in your Supabase SQL Editor.");
        setWorkspaceReady(true);
      }else{
        try{
          const savedPortfolio=localStorage.getItem("cs-portfolio-v1:guest"),savedAlerts=localStorage.getItem("cs-alerts-v1:guest"),savedActivity=localStorage.getItem("cs-activity-v1:guest");
          if(savedPortfolio)setPortfolio(JSON.parse(savedPortfolio));if(savedAlerts)setAlerts(JSON.parse(savedAlerts));if(savedActivity)setActivityHistory(JSON.parse(savedActivity));
        }catch{}
        setWorkspaceReady(true);
      }
    }
    loadWorkspace();
    return ()=>{cancelled=true;};
  },[session?.user?.id]);
  useEffect(()=>{
    if(!workspaceReady)return;
    if(session?.user?.id && supabase){
      const client=supabase;
      const userId=session.user.id;
      const timer=setTimeout(()=>{client.from("user_workspace").upsert({user_id:userId,portfolio,alerts,selected_asset:selected,activity_history:activityHistory,ai_history:aiHistory,updated_at:new Date().toISOString()},{onConflict:"user_id"}).then(({error})=>{if(error)setAuthMessage("Could not sync your workspace. Check the Supabase table and RLS policies.");});},500);
      return ()=>clearTimeout(timer);
    }
    if(!session){localStorage.setItem("cs-portfolio-v1:guest",JSON.stringify(portfolio));localStorage.setItem("cs-alerts-v1:guest",JSON.stringify(alerts));localStorage.setItem("cs-activity-v1:guest",JSON.stringify(activityHistory));}
  },[portfolio,alerts,selected,activityHistory,aiHistory,session?.user?.id,workspaceReady]);
  useEffect(()=>{
    if(!assets.length)return;
    setAlerts(current=>current.map(alert=>{
      if(!alert.active||alert.triggered)return alert;
      const price=assets.find(asset=>asset.symbol===alert.symbol)?.price;
      if(!price)return alert;
      const hit=alert.direction==="above"?price>=alert.price:price<=alert.price;
      if(hit){setAlertEvents(events=>[`${alert.symbol} crossed ${money(alert.price)}`,...events].slice(0,8));return {...alert,triggered:true,active:false};}
      return alert;
    }));
  },[assets]);
  useEffect(() => {
    fetch("/api/news").then(r=>r.ok?r.json():null).then(d=>setNews(d?.items??[])).catch(()=>setNews([]));
  },[]);

  const active = assets.find(a=>a.symbol===selected);
  const filtered = useMemo(()=>assets.filter(a=>shortName(a.symbol).toLowerCase().includes(query.toLowerCase())),[assets,query]);
  const visibleNews = useMemo(()=>newsFilter==="All"?news:news.filter(n=>n.source===newsFilter),[news,newsFilter]);
  const totalVolume = assets.reduce((s,a)=>s+a.quoteVolume,0);
  const gainers = assets.filter(a=>a.change24h>0).length;
  const marketEvents = useMemo(()=>news.slice(0,12).map(n=>{
    const text=(n.title+" "+n.description).toLowerCase();
    const matched=assets.filter(a=>new RegExp("\\b"+shortName(a.symbol)+"\\b","i").test(text));
    const riskWords=["hack","exploit","lawsuit","ban","liquidation","outage","breach","fraud","investigation"];
    const positiveWords=["approval","partnership","launch","adoption","inflow","upgrade"];
    const severity=riskWords.some(w=>text.includes(w))?"High":positiveWords.some(w=>text.includes(w))?"Watch":"Info";
    return {...n,matched:matched.map(a=>a.symbol),severity};
  }).filter(n=>n.severity!=="Info"||n.matched.length>0).slice(0,6),[news,assets]);
  const anomalies=useMemo(()=>assets.filter(a=>Math.abs(a.change24h)>=3).sort((a,b)=>Math.abs(b.change24h)-Math.abs(a.change24h)),[assets]);
  async function generateBrief(){
    setBriefBusy(true);setBriefError("");setBrief(null);
    try{const r=await fetch("/api/brief",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({assets,news:news.slice(0,10),portfolio:portfolioExposure.map(h=>({symbol:h.symbol,weight:h.weight,value:h.value,avgPrice:h.avgPrice,quantity:h.quantity}))})});const d=await r.json();if(!r.ok)throw new Error(d.error||"Briefing unavailable");setBrief(d.brief);setBriefTab("overview");recordActivity("ai","Generated daily AI market briefing");}
    catch(e){setBriefError(e instanceof Error?e.message:"Unable to generate briefing.");}
    finally{setBriefBusy(false);}
  }

  const closes=candles.map(c=>c.price);
  const ema=(values:number[],period:number)=>{if(values.length<period)return null;const k=2/(period+1);return values.slice(1).reduce((prev,value)=>value*k+prev*(1-k),values[0]);};
  const rsi=(values:number[])=>{if(values.length<15)return null;let gains=0,losses=0;for(let i=values.length-14;i<values.length;i++){const d=values[i]-values[i-1];if(d>0)gains+=d;else losses-=d;}if(losses===0)return 100;const rs=(gains/14)/(losses/14);return 100-100/(1+rs);};
  const currentRsi=rsi(closes),ema12=ema(closes,12),ema26=ema(closes,26);
  const macd=ema12!==null&&ema26!==null?ema12-ema26:null;
  const sma20=closes.length>=20?closes.slice(-20).reduce((a,b)=>a+b,0)/20:null;
  const std20=sma20!==null?Math.sqrt(closes.slice(-20).reduce((s,v)=>s+(v-sma20)**2,0)/20):null;
  const bollinger=sma20!==null&&std20!==null?{upper:sma20+2*std20,middle:sma20,lower:sma20-2*std20}:null;
  const sentiment=(headline:string)=>{const pos=["surge","rally","gain","growth","approval","adoption","bullish","record","launch","partnership","inflow"];const neg=["crash","drop","fall","hack","lawsuit","ban","fraud","bearish","outflow","risk","warning","liquidation"];const t=headline.toLowerCase();const score=pos.filter(w=>t.includes(w)).length-neg.filter(w=>t.includes(w)).length;return score>0?"Positive":score<0?"Negative":"Neutral";};
  const sentimentCounts={positive:news.filter(n=>sentiment(n.title)==="Positive").length,negative:news.filter(n=>sentiment(n.title)==="Negative").length,neutral:news.filter(n=>sentiment(n.title)==="Neutral").length};
  const classifiedNews=useMemo(()=>news.filter(n=>(sentimentFilter==="All"||sentiment(n.title)===sentimentFilter)&&(`${n.title} ${n.source} ${n.description}`).toLowerCase().includes(sentimentQuery.toLowerCase())),[news,sentimentFilter,sentimentQuery]);
  const portfolioValue=portfolio.reduce((s,h)=>s+(assets.find(a=>a.symbol===h.symbol)?.price??h.avgPrice)*h.quantity,0);
  const portfolioCostValue=portfolio.reduce((s,h)=>s+h.avgPrice*h.quantity,0);
  const portfolioPnl=portfolioValue-portfolioCostValue;
  const portfolioExposure=portfolio.map(h=>{const value=(assets.find(a=>a.symbol===h.symbol)?.price??h.avgPrice)*h.quantity;return {...h,value,weight:portfolioValue?value/portfolioValue*100:0};});
  const portfolioImpact=portfolioExposure.map(h=>{const a=assets.find(x=>x.symbol===h.symbol);return {...h,change:a?.change24h??0,impact:(a?.change24h??0)/100*h.value};});
  const scenarioImpact=portfolioValue*scenarioMove/100;
  const concentration=portfolioExposure.reduce((m,h)=>Math.max(m,h.weight),0);
  const portfolioRisk=portfolio.length?Math.min(100,Math.round(concentration*.65+Math.min(35,Math.abs(portfolioPnl/(portfolioCostValue||1))*100))):0;
  const tvSymbol = "BINANCE:"+selected;
  function addHolding(){const quantity=Number(portfolioQty),price=Number(portfolioCost||assets.find(a=>a.symbol===portfolioSymbol)?.price);if(quantity<=0||price<=0||!Number.isFinite(quantity)||!Number.isFinite(price))return;setPortfolio(old=>[...old.filter(h=>h.symbol!==portfolioSymbol),{symbol:portfolioSymbol,quantity,avgPrice:price}]);recordActivity("portfolio","Updated "+shortName(portfolioSymbol)+" holding");setPortfolioQty("0.01");setPortfolioCost("");}
  function addAlert(){const price=Number(alertPrice);if(price<=0||!Number.isFinite(price))return;setAlerts(old=>[{id:crypto.randomUUID(),symbol:alertSymbol,direction:alertDirection,price,active:true,triggered:false},...old]);recordActivity("alert","Created "+shortName(alertSymbol)+" "+alertDirection+" alert at "+money(price));setAlertPrice("");}


  async function submitAuth(){
    if(!supabase){setAuthMessage("Authentication is not configured yet. Add the Supabase environment variables in Vercel.");return;}
    setAuthBusy(true);setAuthMessage("");
    try{
      if(authMode==="signup"){
        const {data,error}=await supabase.auth.signUp({email:authEmail,password:authPassword,options:{emailRedirectTo:window.location.origin+"/auth/callback"}});
        if(error)throw error;
        if(!data.session)setAuthMessage("Account created. Check your email to confirm your address, then sign in.");
        else{setAuthOpen(false);setAuthPassword("");}
      }else{
        const {error}=await supabase.auth.signInWithPassword({email:authEmail,password:authPassword});
        if(error)throw error;
        setAuthOpen(false);setAuthPassword("");
      }
    }catch(e){setAuthMessage(e instanceof Error?e.message:"Authentication failed.");}
    finally{setAuthBusy(false);}
  }
  async function signInGoogle(){
    if(!supabase){setAuthMessage("Authentication is not configured. Add Supabase URL and publishable key in Vercel.");return;}
    const {error}=await supabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:window.location.origin+"/auth/callback"}});
    if(error)setAuthMessage(error.message);
  }
  async function signOut(){if(supabase)await supabase.auth.signOut();setAuthOpen(false);}

  async function analyze() {
    setThinking(true); setAnswer("");
    try {
      const r=await fetch("/api/ai",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question,assets,news:news.slice(0,6)})});
      const d=await r.json(); if(!r.ok) throw new Error(d.error||"AI analysis failed"); setAnswer(d.answer); setAiDepth(false); const saved={question,answer:d.answer,createdAt:new Date().toISOString()}; setAiHistory(current=>[saved,...current].slice(0,30)); recordActivity("ai","Asked Sentinel: "+question.slice(0,100));
    } catch(e) {setAnswer(e instanceof Error?e.message:"AI analysis unavailable. Check GROQ_API_KEY in Vercel.");}
    finally {setThinking(false);}
  }

  return <main className="shell">
    <SiteNav/>
    <section className="market-ticker" aria-label="Live cryptocurrency prices">
      <div className="market-ticker-label"><span className="ticker-live-dot"/> LIVE MARKETS</div>
      <div className="market-ticker-window">
        <div className="market-ticker-track">
          {[0,1].map(copy=><div className="market-ticker-group" key={copy} aria-hidden={copy===1}>
            {(assets.length?assets.slice(0,10):[]).map(asset=><button type="button" className="market-ticker-item" key={asset.symbol+"-"+copy} onClick={()=>setSelected(asset.symbol)} tabIndex={copy===1?-1:0}>
              <span className={"ticker-coin ticker-"+shortName(asset.symbol).toLowerCase()}>{shortName(asset.symbol).slice(0,1)}</span>
              <b>{shortName(asset.symbol)}</b>
              <span className="ticker-price">{money(asset.price)}</span>
              <strong className={asset.change24h>=0?"positive":"negative"}>{asset.change24h>=0?"+":""}{asset.change24h.toFixed(2)}%</strong>
            </button>)}
            {!assets.length&&<span className="ticker-loading">Connecting to live market data…</span>}
          </div>)}
        </div>
      </div>
    </section>
    <section className={"main dashboard-tab-"+activeTab}>
      <div className="dashboard-tabbar">
        <button type="button" className="dashboard-menu-toggle" aria-expanded={mobileMenuOpen} aria-controls="dashboard-section-tabs" onClick={()=>setMobileMenuOpen(open=>!open)}>
          <span className="dashboard-menu-icon">{mobileMenuOpen?"×":"☰"}</span> Sections <span className="dashboard-menu-chevron">⌄</span>
        </button>
        <nav id="dashboard-section-tabs" className={"dashboard-section-tabs "+(mobileMenuOpen?"is-open":"")} aria-label="Dashboard sections">
          {([{id:"market",label:"Market"},{id:"analysis",label:"Analysis"},{id:"news",label:"News"},{id:"portfolio",label:"Portfolio"}] as const).map(tab=><button type="button" key={tab.id} className={activeTab===tab.id?"active":""} aria-pressed={activeTab===tab.id} onClick={()=>{setActiveTab(tab.id);setMobileMenuOpen(false);}}>{tab.label}</button>)}
        </nav>
      </div>
      <header className="topbar"><div><div className="eyebrow">LIVE — MARKET OVERVIEW</div><h1>Market overview</h1></div><div className="top-actions"><span className="live-pill"><i/> LIVE DATA</span><button className="icon-button" onClick={refresh} aria-label="Refresh"><RefreshCw size={17}/></button>{session?<button className="account-button" onClick={()=>setAuthOpen(true)}><UserRound size={15}/>{session.user.email?.split("@")[0]||"Account"}</button>:<button className="account-button" onClick={()=>{setAuthOpen(true);setAuthMessage("");}}><UserRound size={15}/> Sign in</button>}</div></header>
      {error&&<div className="notice">Market data connection issue: {error}. Retrying automatically.</div>}
      <section className="welcome" id="overview"><div><div className="eyebrow">YOUR MARKET, DECODED</div><h2>See the signal.<br/><span>Understand the risk.</span></h2><p>Real-time market intelligence with AI-assisted analysis, risk context and market-moving headlines.</p></div><div className="welcome-art"><div className="orb orb-one"/><div className="orb orb-two"/><div className="orb-core"><ShieldCheck size={42}/></div><div className="orbit-ring"/></div></section>
      <section className="stats-grid">
        <div className="stat-card"><div className="stat-label">TRACKED ASSETS <Activity size={16}/></div><div className="stat-value">{assets.length||"—"}<small> markets</small></div><div className="stat-foot">Top spot pairs tracked</div></div>
        <div className="stat-card"><div className="stat-label">24H QUOTE VOLUME <TrendingUp size={16}/></div><div className="stat-value">{assets.length? "$"+compact(totalVolume):"—"}</div><div className="stat-foot">Across tracked assets</div></div>
        <div className="stat-card"><div className="stat-label">POSITIVE MOMENTUM <ArrowUpRight size={16}/></div><div className="stat-value">{assets.length?gainers+"/"+assets.length:"—"}</div><div className="stat-foot">Assets up over 24 hours</div></div>
        <div className="stat-card"><div className="stat-label">RISK MONITOR <ShieldCheck size={16}/></div><div className="stat-value">Active</div><div className="stat-foot">Market conditions monitored</div></div>
      </section>

      <section className="sentinel-engine" id="event-intelligence">
        <div className="section-heading"><div><div className="eyebrow">SIGNAL CORRELATION · LIVE EVIDENCE</div><h2>Sentinel Intelligence Engine</h2><p>Connects publisher headlines, Binance price action and your recorded holdings. Rules are explicit; AI interpretation is generated separately.</p></div><span className="live-pill"><i/> LIVE ANALYSIS</span></div>
        <div className="engine-grid">
          <div className="panel engine-events"><div className="panel-head"><div><div className="eyebrow">MARKET EVENT INTELLIGENCE</div><h3>Events worth reviewing</h3></div><span className="news-count">{marketEvents.length} signals</span></div>
            {marketEvents.length?marketEvents.map((event,i)=><article className="engine-event-card" key={event.link+i}><div className="engine-event-top"><span className={"event-severity "+event.severity.toLowerCase()}>{event.severity} priority</span><span>{event.source}</span></div><h4>{event.title}</h4><p>{event.matched.length?"Tracked asset references":"Market-wide headline · no tracked ticker explicitly named"}</p><div className="event-card-foot">{event.matched.length>0?<div className="event-tickers">{event.matched.map(symbol=><button key={symbol} onClick={()=>setSelected(symbol)}>{shortName(symbol)}</button>)}</div>:<span className="event-no-ticker">No ticker match</span>}<a href={event.link} target="_blank" rel="noreferrer">Verify source <ExternalLink size={11}/></a></div><small>Publisher: {event.source} · {event.publishedAt?new Date(event.publishedAt).toLocaleString():"recent"}</small></article>):<p className="engine-empty">No high-priority keywords or ticker-linked headlines in the current feed. This is not proof that no market event exists.</p>}
          </div>
          <div className="panel engine-anomalies"><div className="eyebrow">PRICE ANOMALY DETECTION</div><h3>Unusual 24h moves</h3><p className="panel-desc">Rule-based threshold: absolute 24-hour change of at least 3%. This is a screening rule, not statistical anomaly detection.</p>
            {anomalies.length?anomalies.map(a=><button className={"anomaly-card "+(selected===a.symbol?"selected":"")} key={a.symbol} onClick={()=>setSelected(a.symbol)}><span className="anomaly-asset"><b>{shortName(a.symbol)}</b><small>{money(a.price)}</small></span><span className="anomaly-meter"><i style={{width:Math.min(100,Math.abs(a.change24h)/10*100)+"%"}}/></span><strong className={a.change24h>=0?"positive":"negative"}>{a.change24h>=0?"+":""}{a.change24h.toFixed(2)}%</strong><span className="anomaly-open">View chart ↗</span></button>):<p className="engine-empty">No tracked asset currently exceeds the ±3% screening threshold.</p>}
          </div>
        </div>
        <div className="engine-grid">
          <div className="panel engine-portfolio"><div className="eyebrow">PERSONAL PORTFOLIO INTELLIGENCE</div><h3>Live exposure to market moves</h3><p className="panel-desc">Estimated mark-to-market contribution using current Binance price changes and your saved quantities.</p>
            {portfolioImpact.length?<><div className="portfolio-intel-summary"><div><span>PORTFOLIO VALUE</span><b>{money(portfolioValue)}</b></div><div><span>EST. 24H CONTRIBUTION</span><b className={portfolioImpact.reduce((s,h)=>s+h.impact,0)>=0?"positive":"negative"}>{money(portfolioImpact.reduce((s,h)=>s+h.impact,0))}</b></div></div>{portfolioImpact.sort((a,b)=>Math.abs(b.impact)-Math.abs(a.impact)).map(h=><button className="portfolio-impact-row" key={h.symbol} onClick={()=>setSelected(h.symbol)}><span className="portfolio-impact-name"><b>{shortName(h.symbol)}</b><small>{h.weight.toFixed(1)}% of portfolio · {h.change>=0?"+":""}{h.change.toFixed(2)}% 24h</small></span><span className="portfolio-impact-bar"><i style={{width:h.weight+"%"}}/></span><strong className={h.impact>=0?"positive":"negative"}>{h.impact>=0?"+":""}{money(h.impact)}</strong></button>)}</>:<div className="engine-portfolio-empty"><span className="portfolio-empty-icon"><ShieldCheck size={20}/></span><b>Your portfolio context is missing</b><p>Add your positions to see which assets drive your exposure and estimated daily P&amp;L.</p><a href="#portfolio">Add portfolio holdings <ArrowUpRight size={12}/></a></div>}
          </div>
          <div className="panel engine-simulator"><div className="eyebrow">WHAT-IF SCENARIO SIMULATOR</div><h3>Portfolio shock test</h3><p className="panel-desc">Apply a uniform hypothetical price move to the current portfolio value. This is a simple sensitivity calculation, not a forecast.</p><div className="scenario-value">{scenarioMove>0?"+":""}{scenarioMove}%</div><input aria-label="Hypothetical market move" type="range" min="-50" max="50" step="1" value={scenarioMove} onChange={e=>setScenarioMove(Number(e.target.value))}/><div className="scenario-range"><span>-50%</span><span>0%</span><span>+50%</span></div><div className="scenario-result"><span>Estimated P&amp;L impact</span><b className={scenarioImpact>=0?"positive":"negative"}>{scenarioImpact>=0?"+":""}{money(scenarioImpact)}</b></div><small>Assumes every holding moves by the same percentage; excludes fees, slippage and correlations.</small></div>
        </div>
        <div className="panel engine-brief"><div className="engine-brief-heading"><div><div className="eyebrow">DAILY AI MARKET BRIEFING</div><h3><Sparkles size={17}/> Your evidence-based daily brief</h3><p className="panel-desc">A structured research note built from the latest Binance snapshot, publisher headlines and your saved positions.</p></div><button className="primary-button" onClick={generateBrief} disabled={briefBusy||!assets.length}>{briefBusy?<><RefreshCw className="spin" size={14}/> Building report…</>:"Generate briefing"}</button></div>{briefError&&<div className="notice">{briefError}</div>}{brief&&<div className="brief-report"><div className="brief-report-top"><span><i/> GENERATED FROM LIVE INPUTS</span><span>{new Date().toLocaleString()}</span></div><div className="brief-executive"><div className="eyebrow">EXECUTIVE READ</div><p>{brief.executiveSummary}</p></div><div className="brief-tabs">{[{id:"overview",label:"Market signals"},{id:"signals",label:"News intelligence"},{id:"portfolio",label:"Portfolio"},{id:"scenarios",label:"Scenarios"}].map(t=><button key={t.id} className={briefTab===t.id?"active":""} onClick={()=>setBriefTab(t.id as typeof briefTab)}>{t.label}</button>)}</div>{briefTab==="overview"&&<div className="brief-card-grid">{brief.marketSignals.map((s,i)=><article className="brief-insight-card" key={i}><span className={"brief-direction "+s.direction}>{s.direction}</span><h4>{s.title}</h4><p>{s.detail}</p><small>Evidence: {s.evidence}</small></article>)}</div>}{briefTab==="signals"&&<div className="brief-news-list">{brief.newsInsights.map((n,i)=><article className="brief-news-item" key={i}><div><span className="brief-source">{n.source}</span><span className={"brief-confidence "+n.confidence}>{n.confidence} confidence</span></div><h4>{n.headline}</h4><p>{n.impact}</p>{n.link&&<a href={n.link} target="_blank" rel="noreferrer">Open publisher source <ExternalLink size={12}/></a>}</article>)}</div>}{briefTab==="portfolio"&&<div className="brief-news-list">{brief.portfolioReadout.length?brief.portfolioReadout.map((p,i)=><article className="brief-news-item" key={i}><span className="brief-source">{p.symbol}</span><h4>{p.observation}</h4><p><b>Watchpoint:</b> {p.watchpoint}</p></article>):<p className="brief-empty">No portfolio positions were supplied. Add holdings to unlock portfolio-specific analysis.</p>}</div>}{briefTab==="scenarios"&&<div className="brief-card-grid">{brief.scenarios.map((s,i)=><article className="brief-insight-card" key={i}><span className="brief-source">{s.name}</span><h4>Trigger</h4><p>{s.trigger}</p><h4>Potential implication</h4><p>{s.implication}</p><small>Invalidation: {s.invalidation}</small></article>)}</div>}<details className="brief-limitations"><summary>Data limitations & methodology</summary><ul>{brief.limitations.map((item,i)=><li key={i}>{item}</li>)}</ul></details></div>}</div>
      </section>
      <section className="content-grid" id="markets">
        <div className="panel chart-panel"><div className="panel-head"><div><div className="eyebrow">PRICE PERFORMANCE</div><h3>{shortName(selected)} <span className="muted">/ USDT</span></h3></div><select value={selected} onChange={e=>setSelected(e.target.value)}>{(assets.length?assets:[{symbol:"BTCUSDT"},{symbol:"ETHUSDT"},{symbol:"SOLUSDT"},{symbol:"BNBUSDT"},{symbol:"XRPUSDT"},{symbol:"ADAUSDT"}] as any[]).map(a=><option key={a.symbol} value={a.symbol}>{shortName(a.symbol)}</option>)}</select></div>
          <div className="price-line">{active?money(active.price):loading?"Loading…":"Unavailable"} {active&&<span className={active.change24h>=0?"positive":"negative"}>{active.change24h>=0?"+":""}{active.change24h.toFixed(2)}%</span>}</div>
          <div className="chart-wrap">{candles.length?<ResponsiveContainer width="100%" height="100%"><AreaChart data={candles}><defs><linearGradient id="priceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#62e6b5" stopOpacity={0.28}/><stop offset="100%" stopColor="#62e6b5" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#202b37" strokeDasharray="3 5" vertical={false}/><XAxis dataKey="time" tick={{fill:"#718094",fontSize:10}} axisLine={false} tickLine={false}/><YAxis domain={["auto","auto"]} orientation="right" tick={{fill:"#718094",fontSize:10}} axisLine={false} tickLine={false} width={64}/><Tooltip contentStyle={{background:"#101923",border:"1px solid #293747",borderRadius:10}} formatter={(v:any)=>money(Number(v))}/><Area type="monotone" dataKey="price" stroke="#62e6b5" strokeWidth={2} fill="url(#priceFill)" dot={false}/></AreaChart></ResponsiveContainer>:<div className="chart-empty">{loading?"Loading price history…":"Price history unavailable"}</div>}</div>
          <div className="chart-meta"><span>1H interval · Last 36 hours</span><span>Source: Binance Spot</span></div>
        </div>
        <div className="panel"><div className="panel-head"><div><div className="eyebrow">MARKET SNAPSHOT</div><h3>Asset watchlist</h3></div><span className="tiny-live">● LIVE</span></div><div className="searchbox"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find an asset..."/></div><div className="asset-list">{filtered.map(a=><button className={"asset-row "+(selected===a.symbol?"chosen":"")} key={a.symbol} onClick={()=>setSelected(a.symbol)}><span className={"coin-icon "+shortName(a.symbol).toLowerCase()}>{shortName(a.symbol).slice(0,1)}</span><span className="asset-name"><b>{shortName(a.symbol)}</b><small>{a.symbol}</small></span><span className="asset-price"><b>{money(a.price)}</b><small className={a.change24h>=0?"positive":"negative"}>{a.change24h>=0?"+":""}{a.change24h.toFixed(2)}%</small></span></button>)}</div>{!assets.length&&!loading&&<p className="muted">Waiting for market data provider…</p>}</div>
      </section>


      <section className="module-section" id="technical">
        <div className="section-heading"><div><div className="eyebrow">TECHNICAL ANALYSIS</div><h2>Technical signal desk</h2><p>Indicators calculated from the selected asset's hourly candles.</p></div><span className="tv-label">{candles.length} CANDLES</span></div>
        <div className="indicator-grid">
          <div className="panel indicator-card"><span>RSI (14)</span><b>{currentRsi===null?"—":currentRsi.toFixed(1)}</b><small>{currentRsi===null?"Insufficient history":currentRsi>70?"Potentially overbought":currentRsi<30?"Potentially oversold":"Mid-range momentum"}</small></div>
          <div className="panel indicator-card"><span>MACD (12, 26)</span><b>{macd===null?"—":money(macd)}</b><small>{macd===null?"Insufficient history":macd>=0?"12 EMA above 26 EMA":"12 EMA below 26 EMA"}</small></div>
          <div className="panel indicator-card"><span>EMA 12</span><b>{ema12===null?"—":money(ema12)}</b><small>Short-term exponential average</small></div>
          <div className="panel indicator-card"><span>BOLLINGER (20, 2)</span><b>{bollinger?money(bollinger.middle):"—"}</b><small>{bollinger?"Upper "+money(bollinger.upper)+" · Lower "+money(bollinger.lower):"Need 20 candles"}</small></div>
        </div>
        <div className="panel technical-chart"><div className="panel-head"><h3>{shortName(selected)} technical history</h3><span className="tiny-live">BINANCE · 1H</span></div><div className="chart-wrap">{candles.length?<ResponsiveContainer width="100%" height="100%"><AreaChart data={candles}><CartesianGrid stroke="#202b37" strokeDasharray="3 5" vertical={false}/><XAxis dataKey="time" tick={{fill:"#718094",fontSize:10}} axisLine={false} tickLine={false}/><YAxis domain={["auto","auto"]} orientation="right" tick={{fill:"#718094",fontSize:10}} axisLine={false} tickLine={false}/><Tooltip contentStyle={{background:"#101923",border:"1px solid #293747"}} formatter={(v:any)=>money(Number(v))}/><Area type="monotone" dataKey="price" stroke="#62e6b5" fill="#62e6b522" dot={false}/></AreaChart></ResponsiveContainer>:<div className="chart-empty">Waiting for candle history…</div>}</div><p className="pulse-note">Indicators are descriptive, not standalone buy or sell recommendations.</p></div>
      </section>
      <section className="module-section" id="sentiment">
        <div className="section-heading"><div><div className="eyebrow">NEWS & SENTIMENT INTELLIGENCE</div><h2>News sentiment monitor</h2><p>Scan the latest headlines, narrow by sentiment and inspect the publisher before opening a story.</p></div><span className="news-count">{news.length} STORIES ANALYZED</span></div>
        <div className="sentiment-overview">
          <div className="panel sentiment-stat sentiment-positive"><span><i/> POSITIVE SIGNALS</span><b>{sentimentCounts.positive}</b><small>Potentially favorable language</small></div>
          <div className="panel sentiment-stat sentiment-neutral"><span><i/> NEUTRAL SIGNALS</span><b>{sentimentCounts.neutral}</b><small>Informational or mixed language</small></div>
          <div className="panel sentiment-stat sentiment-negative"><span><i/> NEGATIVE SIGNALS</span><b>{sentimentCounts.negative}</b><small>Potential risk-related language</small></div>
        </div>
        <div className="panel sentiment-board">
          <div className="sentiment-board-head"><div><div className="eyebrow">EDITORIAL SIGNALS</div><h3>Headline classification</h3><p>Keyword-based first-pass classification — not a measure of actual market impact.</p></div><div className="sentiment-search"><Search size={15}/><input value={sentimentQuery} onChange={e=>setSentimentQuery(e.target.value)} placeholder="Search headlines or publishers"/></div></div>
          <div className="sentiment-toolbar">
            <div className="sentiment-tabs">{["All","Positive","Neutral","Negative"].map(filter=><button key={filter} className={sentimentFilter===filter?"active":""} onClick={()=>setSentimentFilter(filter)}>{filter}<span>{filter==="All"?news.length:sentimentCounts[filter.toLowerCase() as "positive"|"neutral"|"negative"]}</span></button>)}</div>
            <span className="sentiment-results">Showing {Math.min(classifiedNews.length,12)} of {classifiedNews.length}</span>
          </div>
          <div className="sentiment-cards">{classifiedNews.slice(0,12).map((n,i)=><a className="sentiment-story" href={n.link} target="_blank" rel="noreferrer" key={n.link+i}>
            <div className="sentiment-story-top"><span className={"sentiment-tag "+sentiment(n.title).toLowerCase()}>{sentiment(n.title)}</span><span className="sentiment-story-source">{n.source}</span></div>
            <h4>{n.title}</h4>
            {n.description&&<p>{n.description}</p>}
            <div className="sentiment-story-foot"><span>{n.publishedAt?new Date(n.publishedAt).toLocaleString():"Recently published"}</span><span>Read story <ExternalLink size={12}/></span></div>
          </a>)}
          {!classifiedNews.length&&<div className="news-empty">No headlines match this filter. Try another sentiment or search term.</div>}</div>
          <div className="sentiment-disclaimer">Sentiment is inferred from headline keywords only. Verify the original article; classification can miss context, sarcasm and negation.</div>
        </div>
      </section>
      <section className="module-section portfolio-workspace" id="portfolio">
        <div className="section-heading portfolio-section-heading"><div><div className="eyebrow">PORTFOLIO & RISK</div><h2>Your portfolio, clearly in view.</h2><p>Track live holdings, understand performance and spot concentration risk before it becomes a problem.</p></div><span className="portfolio-save-state"><i/>{session?"PERSONAL CLOUD WORKSPACE":"BROWSER WORKSPACE"}</span></div>
        <div className="portfolio-overview">
          <div className="panel portfolio-total-card"><div className="portfolio-card-top"><span>ESTIMATED PORTFOLIO VALUE</span><span className="portfolio-icon"><Activity size={16}/></span></div><strong>{money(portfolioValue)}</strong><small>Based on latest available market prices</small></div>
          <div className="panel portfolio-pnl-card"><div className="portfolio-card-top"><span>UNREALIZED PROFIT / LOSS</span><span className="portfolio-icon"><TrendingUp size={16}/></span></div><strong className={portfolioPnl>=0?"positive":"negative"}>{portfolioPnl>=0?"+":""}{money(portfolioPnl)}</strong><small>{portfolioCostValue>0?((portfolioPnl/portfolioCostValue)*100).toFixed(2)+"% against recorded entry cost":"Add holdings to calculate performance"}</small></div>
          <div className="panel portfolio-risk-card"><div className="portfolio-card-top"><span>LARGEST ASSET WEIGHT</span><span className="portfolio-icon"><Activity size={16}/></span></div><strong>{concentration.toFixed(1)}%</strong><small>{portfolioExposure.length?shortName(portfolioExposure.reduce((a,b)=>a.weight>b.weight?a:b).symbol)+" is your largest position":"No positions recorded yet"}</small></div>
          <div className="panel portfolio-risk-card"><div className="portfolio-card-top"><span>CONCENTRATION RISK</span><span className="portfolio-icon"><ShieldCheck size={16}/></span></div><strong className={portfolio.length?(portfolioRisk>=65?"negative":portfolioRisk>=35?"warning-text":"positive"):""}>{portfolio.length?(portfolioRisk>=65?"High":portfolioRisk>=35?"Moderate":"Lower"):"—"}</strong><small>{portfolio.length?"Indicative score based on largest position and P&L proxy":"Risk indicator appears when you add assets"}</small></div>
        </div>
        <div className="portfolio-main-grid">
          <div className="panel portfolio-add-card"><div className="portfolio-subheading"><div><div className="eyebrow">PORTFOLIO BUILDER</div><h3>Add or update a position</h3><p>Record the amount you hold and your average purchase price.</p></div><span className="portfolio-step">01 / POSITION</span></div>
            <div className="portfolio-inputs"><label>CRYPTO ASSET<select value={portfolioSymbol} onChange={e=>setPortfolioSymbol(e.target.value)}>{["BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT","XRPUSDT","ADAUSDT"].map(s=><option key={s} value={s}>{shortName(s)}</option>)}</select></label><label>QUANTITY HELD<input type="number" min="0" step="any" value={portfolioQty} onChange={e=>setPortfolioQty(e.target.value)} placeholder="0.00"/></label><label>AVERAGE ENTRY PRICE · USD<input type="number" min="0" step="any" placeholder="Use current market price" value={portfolioCost} onChange={e=>setPortfolioCost(e.target.value)}/></label><button className="primary-button portfolio-add-button" onClick={addHolding}><span>＋</span> Add position</button></div>
            <div className="portfolio-form-hint"><ShieldCheck size={13}/> Your entry price is used to calculate unrealized profit or loss. Leave it blank to use the current market price.</div>
          </div>
          <div className="panel portfolio-risk-guide"><div className="eyebrow">RISK SNAPSHOT</div><h3>Keep an eye on concentration</h3><p>A portfolio heavily weighted toward one asset can be more exposed to that asset's price movements.</p><div className="risk-gauge"><div className="risk-gauge-track"><span style={{width:portfolio.length?concentration+"%":"0%"}}/></div><div className="risk-gauge-labels"><span>0%</span><b>{concentration.toFixed(1)}% largest position</b><span>100%</span></div></div><div className="risk-guide-foot"><span className={portfolio.length?(portfolioRisk>=65?"negative":portfolioRisk>=35?"warning-text":"positive"):""}>{portfolio.length?(portfolioRisk>=65?"High concentration":portfolioRisk>=35?"Moderate concentration":"Lower concentration"):"Waiting for holdings"}</span><small>Indicative portfolio signal · Not investment advice</small></div></div>
        </div>
        <div className="panel portfolio-holdings-card"><div className="portfolio-holdings-heading"><div><div className="eyebrow">YOUR POSITIONS</div><h3>Holdings breakdown</h3><p>Live valuation and allocation of each recorded asset.</p></div><span className="portfolio-count">{portfolio.length} {portfolio.length===1?"ASSET":"ASSETS"}</span></div>
          {portfolioExposure.length?<><div className="portfolio-table-head"><span>ASSET</span><span>QUANTITY</span><span>AVG. ENTRY</span><span>MARKET VALUE</span><span>UNREALIZED P&amp;L</span><span>ALLOCATION</span><span></span></div>{portfolioExposure.map(h=>{const currentPrice=assets.find(a=>a.symbol===h.symbol)?.price??h.avgPrice;const pnl=(currentPrice-h.avgPrice)*h.quantity;return <div className="portfolio-holding" key={h.symbol}><div className="holding-asset"><span className="holding-coin">{shortName(h.symbol).slice(0,1)}</span><div><b>{shortName(h.symbol)}</b><small>{h.symbol}</small></div></div><span>{h.quantity.toLocaleString(undefined,{maximumFractionDigits:8})}</span><span>{money(h.avgPrice)}</span><b>{money(h.value)}</b><span className={pnl>=0?"positive":"negative"}>{pnl>=0?"+":""}{money(pnl)}</span><div className="holding-allocation"><div><span style={{width:h.weight+"%"}}/></div><small>{h.weight.toFixed(1)}%</small></div><button className="holding-remove" onClick={()=>setPortfolio(old=>old.filter(x=>x.symbol!==h.symbol))} aria-label={"Remove "+shortName(h.symbol)}>×</button></div>})}</>:<div className="portfolio-empty"><div className="portfolio-empty-icon"><Activity size={22}/></div><h4>Your portfolio starts here</h4><p>Add your first crypto position above. Your live valuation, unrealized P&amp;L and allocation breakdown will appear here.</p></div>}
          <div className="portfolio-table-footer"><span>Prices are indicative and sourced from the connected market feed.</span><span>{session?"Synced to your account":"Saved in this browser"}</span></div>
        </div>
      </section>
      <section className="module-section" id="alerts">
        <div className="section-heading"><div><div className="eyebrow">SMART ALERTS</div><h2>Intelligent alert center</h2><p>Price conditions are checked on each market refresh while the dashboard is open. Alerts persist in this browser.</p></div></div>
        <div className="panel alert-builder"><label>Asset<select value={alertSymbol} onChange={e=>setAlertSymbol(e.target.value)}>{["BTCUSDT","ETHUSDT","SOLUSDT","BNBUSDT","XRPUSDT","ADAUSDT"].map(s=><option key={s} value={s}>{shortName(s)}</option>)}</select></label><label>Condition<select value={alertDirection} onChange={e=>setAlertDirection(e.target.value as "above"|"below")}><option value="above">Price rises above</option><option value="below">Price falls below</option></select></label><label>Target price (USD)<input type="number" min="0" step="any" value={alertPrice} onChange={e=>setAlertPrice(e.target.value)} placeholder="Target price"/></label><button className="primary-button" onClick={addAlert}>Create alert</button></div>
        <div className="panel"><div className="panel-head"><h3>Configured alerts</h3><span className="news-count">{alerts.length} total</span></div>{alerts.length?alerts.map(a=><div className="alert-row" key={a.id}><span className={"sentiment-tag "+(a.triggered?"positive":"neutral")}>{a.triggered?"Triggered":a.active?"Active":"Paused"}</span><b>{shortName(a.symbol)}</b><span>{a.direction==="above"?"Above":"Below"} {money(a.price)}</span><button onClick={()=>setAlerts(old=>old.filter(x=>x.id!==a.id))}>Delete</button></div>):<p className="muted">No alerts configured yet.</p>}{alertEvents.length>0&&<div className="alert-events"><b>Recent triggers</b>{alertEvents.map((e,i)=><p key={i}>{e}</p>)}</div>}</div>
      </section>
      <section className="news-workspace news-redesign" id="news">
        <div className="news-redesign-heading">
          <div><div className="eyebrow">NEWS & INSIGHTS</div><h2>News & Market Intelligence</h2><p>Curated crypto news, live market context and key movers.</p></div>
          <span className="live-pill"><i/> LIVE FEEDS</span>
        </div>
        <div className="news-redesign-filters">
          <div className="news-topic-pills"><button className={newsFilter==="All"?"selected":""} onClick={()=>setNewsFilter("All")}>All News</button>{Array.from(new Set(news.map(n=>n.source))).slice(0,5).map(source=><button key={source} className={newsFilter===source?"selected":""} onClick={()=>setNewsFilter(source)}>{source}</button>)}</div>
          <span className="news-source-count">{visibleNews.length} STORIES · {new Set(news.map(n=>n.source)).size} SOURCES</span>
        </div>
        <div className="news-redesign-layout">
          <div className="news-editorial-main">
            {visibleNews.length>0?<>
              {visibleNews[0]&&<a className="news-feature-card" href={visibleNews[0].link} target="_blank" rel="noreferrer">
                <div className="news-feature-image">{visibleNews[0].imageUrl?<img src={visibleNews[0].imageUrl} alt="" loading="lazy"/>:<div className="news-feature-fallback"><Newspaper size={36}/><span>FEATURED MARKET STORY</span></div>}<span className="news-feature-badge">✦ FEATURED</span></div>
                <div className="news-feature-copy"><div className="news-card-meta"><span>{visibleNews[0].source}</span><span>{visibleNews[0].publishedAt?new Date(visibleNews[0].publishedAt).toLocaleString(): "Latest"}</span></div><h3>{visibleNews[0].title}</h3><p>{visibleNews[0].description||"Open the original publisher story for the full report and market context."}</p><span className="news-read-link">Read full story <ExternalLink size={13}/></span></div>
              </a>}
              <div className="news-compact-grid">{visibleNews.slice(1,4).map((n,i)=><a className="news-compact-card" key={n.link+i} href={n.link} target="_blank" rel="noreferrer">
                <div className="news-compact-image">{n.imageUrl?<img src={n.imageUrl} alt="" loading="lazy"/>:<div className="news-feature-fallback"><Newspaper size={22}/></div>}</div>
                <div className="news-compact-copy"><div className="news-card-meta"><span>{n.source}</span><span>{n.publishedAt?new Date(n.publishedAt).toLocaleDateString(undefined,{month:"short",day:"numeric"}):"Latest"}</span></div><h4>{n.title}</h4>{n.description&&<p>{n.description}</p>}<span className="news-read-link">Read story <ExternalLink size={11}/></span></div>
              </a>)}</div>
            </>:<div className="news-empty">No headlines available for this feed yet. Try another source or check back shortly.</div>}
            {visibleNews.length>4&&<section className="news-more-panel">
              <div className="news-more-heading"><div><div className="eyebrow">KEEP UP WITH THE MARKET</div><h3>More headlines</h3></div><span>{Math.min(visibleNews.length-4,6)} MORE STORIES</span></div>
              <div className="news-more-list">{visibleNews.slice(4,10).map((n,i)=><a className="news-more-item" key={n.link+i} href={n.link} target="_blank" rel="noreferrer">
                <span className="news-more-index">{String(i+1).padStart(2,"0")}</span><span className="news-more-copy"><b>{n.title}</b><small>{n.source} · {n.publishedAt?new Date(n.publishedAt).toLocaleDateString(undefined,{month:"short",day:"numeric"}):"Latest"}</small></span><ExternalLink size={13}/>
              </a>)}</div>
            </section>}
            <div className="news-bottom-line"><span>Aggregated from external crypto publishers · Headlines may be delayed.</span><a href="https://www.tradingview.com/markets/cryptocurrencies/news/" target="_blank" rel="noreferrer">Explore global coverage <ArrowUpRight size={12}/></a></div>
          </div>
          <aside className="news-market-sidebar">
            <div className="news-side-panel">
              <div className="news-side-heading"><Activity size={18}/><div><h3>Market Pulse</h3><p>Headline sentiment snapshot</p></div></div>
              <div className="news-pulse-row"><span className="pulse-symbol positive">↗</span><div><b>Bullish</b><small>Positive headlines</small></div><strong>{news.length?Math.round(sentimentCounts.positive/news.length*100):0}%</strong><i><span style={{width:(news.length?sentimentCounts.positive/news.length*100:0)+"%"}}/></i></div>
              <div className="news-pulse-row"><span className="pulse-symbol negative">↘</span><div><b>Bearish</b><small>Negative headlines</small></div><strong>{news.length?Math.round(sentimentCounts.negative/news.length*100):0}%</strong><i><span className="bearish-bar" style={{width:(news.length?sentimentCounts.negative/news.length*100:0)+"%"}}/></i></div>
              <div className="news-pulse-row"><span className="pulse-symbol neutral">∿</span><div><b>Neutral</b><small>Unclassified / mixed tone</small></div><strong>{news.length?Math.round(sentimentCounts.neutral/news.length*100):0}%</strong><i><span className="neutral-bar" style={{width:(news.length?sentimentCounts.neutral/news.length*100:0)+"%"}}/></i></div>
              <p className="news-method-note">Keyword-based headline classification, not a predictive sentiment model.</p>
            </div>
            <div className="news-side-panel">
              <div className="news-side-heading"><TrendingUp size={18}/><div><h3>Top Movers</h3><p>Largest 24h moves in tracked assets</p></div></div>
              <div className="news-movers-list">{[...assets].sort((a,b)=>Math.abs(b.change24h)-Math.abs(a.change24h)).slice(0,5).map(asset=><button key={asset.symbol} onClick={()=>setSelected(asset.symbol)} className="news-mover-row"><span className="news-mover-symbol">{shortName(asset.symbol).slice(0,3)}</span><b>{shortName(asset.symbol)}</b><span className="news-mover-price">{money(asset.price)}</span><strong className={asset.change24h>=0?"positive":"negative"}>{asset.change24h>=0?"+":""}{asset.change24h.toFixed(2)}%</strong></button>)}</div>
            </div>
            <div className="news-side-panel news-heatmap-panel">
              <div className="news-side-heading"><Activity size={18}/><div><h3>Market Heatmap</h3><p>24h performance · tracked pairs</p></div></div>
              <div className="news-heatmap-grid">{assets.slice(0,8).map(asset=><button key={asset.symbol} onClick={()=>setSelected(asset.symbol)} className={asset.change24h>=0?"heat-positive":"heat-negative"}><b>{shortName(asset.symbol)}</b><strong>{asset.change24h>=0?"+":""}{asset.change24h.toFixed(2)}%</strong></button>)}</div>
            </div>
          </aside>
        </div>
      </section>

      <section className="content-grid lower-grid" id="intelligence">
        
        <div className="panel"><div className="panel-head"><div><div className="eyebrow">SENTINEL INTELLIGENCE</div><h3><Activity size={18}/> Market pulse</h3></div><span className="tiny-live">● LIVE</span></div><div className="pulse-grid"><div><span>Tracked markets</span><b>{assets.length||"—"}</b></div><div><span>Gainers</span><b className="positive">{assets.length?gainers:"—"}</b></div><div><span>Losers</span><b className="negative">{assets.length?assets.length-gainers:"—"}</b></div><div><span>24h volume</span><b>{assets.length?"$"+compact(totalVolume):"—"}</b></div></div><p className="pulse-note">Snapshot based on the Binance Spot pairs monitored above. Market conditions can change quickly.</p></div>
      </section>
      <div className="sentinel-chat-root">
        {chatOpen&&<section className="sentinel-chat-window" aria-label="Sentinel AI chat">
          <header className="sentinel-chat-head"><div className="sentinel-chat-brand"><span className="sentinel-chat-orb"><BrainCircuit size={19}/></span><span><b>Sentinel AI</b><small><i/> GROQ MULTI-AGENT · ONLINE</small></span></div><div className="sentinel-chat-actions"><button type="button" onClick={()=>setAiDepth(v=>!v)} title="Toggle 3D response view"><Maximize2 size={16}/></button><button type="button" onClick={()=>setChatOpen(false)} aria-label="Close chat"><Minimize2 size={16}/></button></div></header>
          <div className="sentinel-chat-body">
            <div className="sentinel-chat-welcome"><div className="sentinel-welcome-orbit"><span/><span/><span/></div><div><b>Market intelligence, on demand.</b><p>Ask about price action, market risks, headlines or conditional scenarios. I’ll use the latest tracked market snapshot.</p></div></div>
            {answer&&<div className="sentinel-rich-result">
              <div className="sentinel-visual-stage">
                <div className={"sentinel-market-universe "+(aiDepth?"universe-paused":"")}><div className="universe-ring ring-a"/><div className="universe-ring ring-b"/><div className="universe-ring ring-c"/><div className="universe-core"><BrainCircuit size={29}/><b>LIVE<br/>MARKET</b></div>
                  {assets.slice(0,6).map((asset,i)=><button type="button" key={asset.symbol} className={"universe-coin coin-"+i} onClick={()=>{setSelected(asset.symbol);setQuestion("Analyze "+shortName(asset.symbol)+" using its latest price, 24h change and market context.");}} title={"Analyze "+shortName(asset.symbol)}><b>{shortName(asset.symbol)}</b><small className={asset.change24h>=0?"positive":"negative"}>{asset.change24h>=0?"+":""}{asset.change24h.toFixed(2)}%</small></button>)}
                </div>
                <div className="sentinel-stage-caption"><span>INTERACTIVE MARKET CONSTELLATION</span><small>Click an asset to inspect it · Drag-free orbital view</small></div>
              </div>
              <div className="sentinel-ai-response"><div className="sentinel-response-top"><span><Sparkles size={14}/> GROQ INTELLIGENCE</span><button type="button" onClick={()=>setAiDepth(v=>!v)}>{aiDepth?"RESUME MOTION":"PAUSE 3D"}</button></div>
                <div className="sentinel-response-content">{answer.split(/\n+/).filter(Boolean).map((line,i)=><p key={i}>{line}</p>)}</div>
                <div className="sentinel-response-foot">Four specialist agents · Evidence-aware · Informational, not financial advice</div>
              </div>
              <section className="sentinel-data-visual"><div className="sentinel-visual-title"><span>MARKET SNAPSHOT</span><small>Live Binance data · refreshed every 20 seconds</small></div>
                <div className="sentinel-asset-visuals">{assets.slice(0,5).map(asset=><button type="button" key={asset.symbol} onClick={()=>setSelected(asset.symbol)} className="sentinel-asset-tile"><span>{shortName(asset.symbol)}</span><b>{money(asset.price)}</b><i className={asset.change24h>=0?"positive":"negative"}>{asset.change24h>=0?"+":""}{asset.change24h.toFixed(2)}% 24H</i><span className="sentinel-mini-track"><i style={{width:Math.max(4,Math.min(100,50+asset.change24h*5))+"%"}}/></span></button>)}</div>
              </section>
              {news.filter(item=>item.imageUrl).length>0&&<section className="sentinel-media-visual"><div className="sentinel-visual-title"><span>VISUAL NEWS CONTEXT</span><small>Images from linked news sources</small></div><div className="sentinel-media-strip">{news.filter(item=>item.imageUrl).slice(0,3).map(item=><a href={item.link} target="_blank" rel="noreferrer" key={item.link}><img src={item.imageUrl} alt="News story visual" loading="lazy"/><b>{item.title}</b><small>{item.source} · Open source ↗</small></a>)}</div></section>}
            </div>}
            {thinking&&<div className="sentinel-thinking"><span/><span/><span/> Analyzing live context with Groq agents…</div>}
            {!answer&&!thinking&&<div className="sentinel-suggestions"><button type="button" onClick={()=>setQuestion("What are the biggest risks in the current crypto market?")}>What are the key market risks?</button><button type="button" onClick={()=>setQuestion("Compare BTC, ETH and SOL using the latest tracked market data.")}>Compare BTC, ETH and SOL</button><button type="button" onClick={()=>setQuestion("Build bullish, bearish and neutral scenarios for the current market.")}>Explore market scenarios</button></div>}
          </div>
          <form className="sentinel-chat-compose" onSubmit={e=>{e.preventDefault();analyze();}}><textarea value={question} onChange={e=>setQuestion(e.target.value)} rows={2} placeholder="Ask Sentinel anything…" onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();if(!thinking&&question.trim())analyze();}}}/><button type="submit" disabled={thinking||!question.trim()} aria-label="Send message"><Send size={17}/></button></form>
        </section>}
        <button className={"sentinel-chat-launcher "+(chatOpen?"is-open":"")} onClick={()=>setChatOpen(v=>!v)} aria-label={chatOpen?"Close Sentinel AI":"Open Sentinel AI"}>{chatOpen?<X size={22}/>:<><span className="launcher-pulse"/><BrainCircuit size={23}/><span className="launcher-label">ASK SENTINEL</span></>}</button>
      </div>
      <footer><span>CRYPTO SENTINEL © {new Date().getFullYear()}</span><span>Market data: Binance Spot · Charts and widgets: TradingView</span><span>{updated?"Updated "+new Date(updated).toLocaleTimeString():"Connecting to market feed…"}</span></footer>
      {authOpen&&<div className="auth-overlay" role="dialog" aria-modal="true" aria-label="Account access"><div className="auth-modal"><button className="auth-close" onClick={()=>setAuthOpen(false)} aria-label="Close"><X size={18}/></button>{session?<><div className="auth-mark"><UserRound size={22}/></div><div className="eyebrow">YOUR ACCOUNT</div><h2>Workspace session</h2><p className="auth-subtitle">{session.user.email}</p><div className="auth-note">Your workspace, activity history and AI questions are saved to your account and restored on other devices.</div>
          <div className="cloud-history">
            <div className="cloud-history-head"><strong>Recent activity</strong><button type="button" onClick={()=>setHistoryOpen(v=>!v)}>{historyOpen?"Hide":"View all"}</button></div>
            {(historyOpen?activityHistory:activityHistory.slice(0,4)).length?(historyOpen?activityHistory:activityHistory.slice(0,4)).map(item=><div className="cloud-history-item" key={item.id}><span className="cloud-history-type">{item.type.toUpperCase()}</span><span>{item.detail}</span><time>{new Date(item.createdAt).toLocaleString()}</time></div>):<p className="cloud-history-empty">Your activity will appear here as you use Crypto Sentinel.</p>}
            <div className="cloud-history-head"><strong>Saved AI conversations</strong><span>{aiHistory.length}</span></div>
            {aiHistory.slice(0,3).map((item,i)=><div className="cloud-history-item" key={item.createdAt+i}><span className="cloud-history-type">AI</span><span>{item.question}<small className="cloud-ai-answer">{item.answer.slice(0,180)}{item.answer.length>180?"…":""}</small></span><time>{new Date(item.createdAt).toLocaleString()}</time></div>)}
          </div>
          <button className="auth-submit" onClick={signOut}><LogOut size={16}/> Sign out</button></>:<><div className="auth-mark"><ShieldCheck size={23}/></div><div className="eyebrow">CRYPTO SENTINEL ACCOUNT</div><h2>{authMode==="signin"?"Welcome back":"Create your account"}</h2><p className="auth-subtitle">Sign in to keep your portfolio and alerts synced across devices.</p><button className="google-auth" onClick={signInGoogle}><GoogleMark/> Continue with Google</button><div className="auth-divider"><span>OR WITH EMAIL</span></div><label>Email address<div className="auth-input"><Mail size={15}/><input type="email" value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder="you@example.com"/></div></label><label>Password<div className="auth-input"><LockKeyhole size={15}/><input type="password" value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="At least 6 characters"/></div></label><button className="auth-submit" disabled={authBusy||!authEmail||authPassword.length<6} onClick={submitAuth}>{authBusy?"Please wait…":authMode==="signin"?"Sign in":"Create account"}</button><p className="auth-switch">{authMode==="signin"?"New to Crypto Sentinel?":"Already have an account?"} <button onClick={()=>{setAuthMode(authMode==="signin"?"signup":"signin");setAuthMessage("");}}>{authMode==="signin"?"Create account":"Sign in"}</button></p></>}{authMessage&&<div className="auth-message">{authMessage}</div>}</div></div>}
    </section>
  </main>;
}
