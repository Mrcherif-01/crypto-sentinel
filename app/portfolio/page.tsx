"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import SiteNav from "@/components/SiteNav";
import { Activity, ArrowLeft, Plus, Pencil, Trash2, Wallet, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";

type MarketAsset = { symbol:string; price:number; change24h:number; high24h:number; low24h:number; volume:number; quoteVolume:number; trades:number };
type Holding = { symbol:string; quantity:number; avgPrice:number };
const money = (n:number) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:n>=100?2:n>=1?3:6}).format(n);
const name = (s:string) => s.replace(/USDT$/,"");

export default function PortfolioPage() {
  const [markets,setMarkets] = useState<MarketAsset[]>([]);
  const [holdings,setHoldings] = useState<Holding[]>([]);
  const [symbol,setSymbol] = useState("BTCUSDT");
  const [quantity,setQuantity] = useState("");
  const [entry,setEntry] = useState("");
  const [editing,setEditing] = useState<string|null>(null);
  const [session,setSession] = useState<any>(null);
  const [ready,setReady] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [updated,setUpdated] = useState("");

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/market",{cache:"no-store"});
      const d = await r.json();
      if(!r.ok || !Array.isArray(d.items)) throw new Error(d.error || "Live market prices are unavailable.");
      setMarkets(d.items); setUpdated(d.updatedAt || new Date().toISOString()); setError("");
    } catch(e) { setError(e instanceof Error ? e.message : "Unable to refresh market prices."); }
  },[]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh,20000);
    return () => clearInterval(timer);
  },[refresh]);

  useEffect(() => {
    if(!supabase) { loadGuest(); return; }
    const client = supabase;
    let cancelled = false;
    client.auth.getSession().then(async ({data}) => {
      if(cancelled) return;
      setSession(data.session);
      if(data.session?.user?.id) {
        const {data:workspace,error} = await client.from("user_workspace").select("portfolio").eq("user_id",data.session.user.id).maybeSingle();
        if(cancelled) return;
        if(error) setError("Could not load your cloud portfolio. Check the Supabase workspace table and RLS policies.");
        else setHoldings(Array.isArray(workspace?.portfolio) ? workspace.portfolio : []);
      } else loadGuest();
      setReady(true);
    });
    const {data:{subscription}} = client.auth.onAuthStateChange(async (_event,next) => {
      setSession(next); setReady(false);
      if(next?.user?.id) {
        const {data,error} = await client.from("user_workspace").select("portfolio").eq("user_id",next.user.id).maybeSingle();
        if(error) setError("Could not load your cloud portfolio.");
        else setHoldings(Array.isArray(data?.portfolio) ? data.portfolio : []);
      } else loadGuest();
      setReady(true);
    });
    return () => { cancelled=true; subscription.unsubscribe(); };
  },[]);

  function loadGuest() {
    try { const raw = localStorage.getItem("cs-portfolio-v1:guest"); setHoldings(raw ? JSON.parse(raw) : []); }
    catch { setHoldings([]); }
    setReady(true);
  }

  useEffect(() => {
    if(!ready) return;
    if(session?.user?.id && supabase) {
      setBusy(true);
      const client = supabase;
      const timer = setTimeout(async () => {
        const {error} = await client.from("user_workspace").upsert({user_id:session.user.id,portfolio:holdings,updated_at:new Date().toISOString()},{onConflict:"user_id"});
        if(error) setError("Portfolio could not sync to your account. Check Supabase permissions.");
        setBusy(false);
      },450);
      return () => clearTimeout(timer);
    }
    if(!session) { localStorage.setItem("cs-portfolio-v1:guest",JSON.stringify(holdings)); setBusy(false); }
  },[holdings,session?.user?.id,ready]);

  const rows = useMemo(() => holdings.map(h => {
    const market = markets.find(m => m.symbol === h.symbol);
    const price = market?.price ?? h.avgPrice;
    const value = price * h.quantity;
    const cost = h.avgPrice * h.quantity;
    return {...h,price,value,cost,pnl:value-cost,pnlPct:cost ? (value-cost)/cost*100 : 0};
  }),[holdings,markets]);
  const totalValue = rows.reduce((s,h)=>s+h.value,0);
  const totalCost = rows.reduce((s,h)=>s+h.cost,0);
  const totalPnl = totalValue-totalCost;
  const largest = rows.reduce((m,h)=>Math.max(m,totalValue ? h.value/totalValue*100 : 0),0);

  function submitHolding() {
    const qty = Number(quantity);
    const price = Number(entry || markets.find(m=>m.symbol===symbol)?.price);
    if(!Number.isFinite(qty)||qty<=0||!Number.isFinite(price)||price<=0) { setError("Enter a valid quantity and purchase price."); return; }
    setError("");
    if(editing) {
      setHoldings(old=>old.map(h=>h.symbol===editing?{symbol,quantity:qty,avgPrice:price}:h));
      setEditing(null);
    } else {
      setHoldings(old=>{
        const existing=old.find(h=>h.symbol===symbol);
        if(!existing) return [...old,{symbol,quantity:qty,avgPrice:price}];
        const combined=existing.quantity+qty;
        const average=(existing.quantity*existing.avgPrice+qty*price)/combined;
        return old.map(h=>h.symbol===symbol?{symbol,quantity:combined,avgPrice:average}:h);
      });
    }
    setQuantity(""); setEntry("");
  }
  function editHolding(h:Holding) { setEditing(h.symbol); setSymbol(h.symbol); setQuantity(String(h.quantity)); setEntry(String(h.avgPrice)); window.scrollTo({top:0,behavior:"smooth"}); }
  function cancelEdit() { setEditing(null); setQuantity(""); setEntry(""); }
  function removeHolding(asset:string) {
    if(!window.confirm("Remove "+name(asset)+" from your portfolio?")) return;
    setHoldings(old=>old.filter(h=>h.symbol!==asset));
    if(editing===asset) cancelEdit();
  }

  return <main className="shell portfolio-page-shell">
    <aside className="sidebar">
      <Link className="brand" href="/"><span className="brand-mark"><ShieldCheck size={22}/></span><span>CRYPTO<span className="brand-accent">SENTINEL</span><small>MARKET INTELLIGENCE</small></span></Link>
      <div className="nav-label">WORKSPACE</div>
      <Link className="nav-item" href="/"><Activity size={17}/> Market overview</Link>
      <Link className="nav-item active" href="/portfolio"><Wallet size={17}/> My assets</Link>
      <div className="portfolio-page-note"><i/> LIVE PRICES<small>Binance Spot · refreshes every 20s</small></div>
    </aside>
    <section className="main portfolio-page-main">
      <header className="topbar"><div><div className="eyebrow">PERSONAL WORKSPACE</div><h1>My assets</h1></div><div className="top-actions"><span className="live-pill"><i/> LIVE MARKET</span><Link className="portfolio-back-link" href="/"><ArrowLeft size={14}/> Dashboard</Link></div></header>
      <div className="portfolio-page-intro"><div><div className="eyebrow">YOUR HOLDINGS · YOUR NUMBERS</div><h2>Track what you actually own.</h2><p>Add your real crypto quantities and average purchase prices. Market value and unrealized performance update from live Binance Spot prices.</p></div><div className="portfolio-page-mark"><Wallet size={34}/></div></div>
      {error&&<div className="notice">{error}</div>}
      <div className="portfolio-page-metrics">
        <article><span>TOTAL MARKET VALUE</span><b>{money(totalValue)}</b><small>Live market valuation</small></article>
        <article><span>UNREALIZED PROFIT / LOSS</span><b className={totalPnl>=0?"positive":"negative"}>{totalPnl>=0?"+":""}{money(totalPnl)}</b><small>{totalCost?((totalPnl/totalCost)*100).toFixed(2)+"% on recorded cost":"Add positions to calculate"}</small></article>
        <article><span>RECORDED COST BASIS</span><b>{money(totalCost)}</b><small>Quantity × average entry</small></article>
        <article><span>LARGEST ALLOCATION</span><b>{largest.toFixed(1)}%</b><small>Share of current portfolio</small></article>
      </div>
      <div className="portfolio-page-grid">
        <section className="panel portfolio-page-form">
          <div className="eyebrow">{editing?"EDIT POSITION":"ADD REAL HOLDING"}</div><h3>{editing?"Update your position":"Record a purchase"}</h3>
          <p>Enter the asset, quantity held and your average buy price in USD.</p>
          <label>ASSET<select value={symbol} onChange={e=>setSymbol(e.target.value)}>{markets.map(m=><option key={m.symbol} value={m.symbol}>{name(m.symbol)} · {m.symbol}</option>)}</select></label>
          <label>QUANTITY OWNED<input type="number" min="0" step="any" value={quantity} onChange={e=>setQuantity(e.target.value)} placeholder="e.g. 0.25"/></label>
          <label>AVERAGE PURCHASE PRICE (USD)<input type="number" min="0" step="any" value={entry} onChange={e=>setEntry(e.target.value)} placeholder={markets.length?"Current price "+money(markets.find(m=>m.symbol===symbol)?.price||0):"Loading current price…"}/></label>
          <div className="portfolio-form-actions"><button className="primary-button" onClick={submitHolding} disabled={!markets.length||!quantity.trim()}>{editing?<Pencil size={15}/>:<Plus size={16}/>} {editing?"Save changes":"Add to portfolio"}</button>{editing&&<button className="portfolio-cancel" onClick={cancelEdit}>Cancel</button>}</div>
          <div className="portfolio-page-hint"><ShieldCheck size={14}/> Blank purchase price uses the current live price. Adding the same asset combines quantities using a weighted average entry price.</div>
        </section>
        <section className="panel portfolio-page-explainer">
          <div className="eyebrow">HOW THE CALCULATIONS WORK</div><h3>Transparent portfolio logic</h3>
          <div><b>Market value</b><code>quantity × live price</code></div><div><b>Cost basis</b><code>quantity × average entry</code></div><div><b>Unrealized P&amp;L</b><code>market value − cost basis</code></div><div><b>Return</b><code>P&amp;L ÷ cost basis × 100</code></div><div><b>Allocation</b><code>asset value ÷ total value × 100</code></div>
          <small>These are spot-market estimates, not exchange account balances. Deposits, withdrawals, fees, staking rewards and tax lots are not automatically imported.</small>
        </section>
      </div>
      <section className="panel portfolio-page-table">
        <div className="portfolio-page-table-head"><div><div className="eyebrow">YOUR REAL HOLDINGS</div><h3>Asset breakdown</h3><p>{holdings.length} recorded {holdings.length===1?"position":"positions"} · {updated?"Prices refreshed "+new Date(updated).toLocaleTimeString():"Waiting for live prices"}</p></div><span className="portfolio-sync-state">{busy?"SYNCING…":session?"CLOUD SYNC":"SAVED IN THIS BROWSER"}</span></div>
        {rows.length?<div className="portfolio-page-rows">
          <div className="portfolio-page-row portfolio-page-row-labels"><span>ASSET</span><span>QUANTITY</span><span>LIVE PRICE</span><span>MARKET VALUE</span><span>UNREALIZED P&amp;L</span><span>ALLOCATION</span><span>ACTIONS</span></div>
          {rows.map(h=><div className="portfolio-page-row" key={h.symbol}><div className="portfolio-page-asset"><i>{name(h.symbol).slice(0,1)}</i><div><b>{name(h.symbol)}</b><small>{h.symbol}</small></div></div><span>{h.quantity.toLocaleString(undefined,{maximumFractionDigits:8})}</span><span>{money(h.price)}</span><b>{money(h.value)}</b><span className={h.pnl>=0?"positive":"negative"}>{h.pnl>=0?"+":""}{money(h.pnl)}<small className="portfolio-row-sub">{h.pnlPct>=0?"+":""}{h.pnlPct.toFixed(2)}%</small></span><div className="portfolio-page-allocation"><i><span style={{width:(totalValue?h.value/totalValue*100:0)+"%"}}/></i><small>{(totalValue?h.value/totalValue*100:0).toFixed(1)}%</small></div><div className="portfolio-page-actions"><button onClick={()=>editHolding(h)} aria-label={"Edit "+name(h.symbol)}><Pencil size={14}/></button><button onClick={()=>removeHolding(h.symbol)} aria-label={"Remove "+name(h.symbol)}><Trash2 size={14}/></button></div></div>)}
        </div>:<div className="portfolio-page-empty"><Wallet size={27}/><b>No holdings recorded yet</b><p>Add the assets you actually own to calculate live value, cost basis, profit/loss and allocation.</p></div>}
      </section>
      <footer><span>CRYPTO SENTINEL · PERSONAL ASSET TRACKER</span><span>Market prices: Binance Spot</span><span>{session?"Account workspace":"Browser workspace"}</span></footer>
    </section>
  </main>;
}
