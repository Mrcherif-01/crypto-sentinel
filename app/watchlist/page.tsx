"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bookmark, BookmarkCheck, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type AuthUserResult = { data: { user: { id: string } | null }; error: { message: string } | null };
type Asset = { symbol: string; price: number; change24h: number };
const money = (n:number) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:n>=100?2:n>=1?3:6}).format(n);
const label = (symbol:string) => symbol.replace("USDT","");

export default function WatchlistPage() {
  const router = useRouter();
  const [userId,setUserId] = useState("");
  const [symbols,setSymbols] = useState<string[]>([]);
  const [assets,setAssets] = useState<Asset[]>([]);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const client = createClient();
      const auth: AuthUserResult = await client.auth.getUser();
      if(auth.error || !auth.data.user) { router.replace("/login?next=/watchlist"); return; }
      setUserId(auth.data.user.id);
      const [workspace,market] = await Promise.all([
        client.from("user_workspace").select("wishlist").eq("user_id",auth.data.user.id).maybeSingle(),
        fetch("/api/market",{cache:"no-store"}).then(async response=>{if(!response.ok)throw new Error("Market prices are temporarily unavailable.");return response.json();})
      ]);
      if(workspace.error) throw workspace.error;
      setSymbols(Array.isArray(workspace.data?.wishlist)?workspace.data.wishlist:[]);
      setAssets(Array.isArray(market.items)?market.items:[]);
    } catch(reason) {
      setError(reason instanceof Error?reason.message:"Unable to load your watchlist.");
    } finally { setLoading(false); }
  },[router]);

  useEffect(()=>{load();},[load]);

  async function remove(symbol:string) {
    const next=symbols.filter(item=>item!==symbol);
    setSymbols(next);
    const {error:saveError}=await createClient().from("user_workspace").upsert({user_id:userId,wishlist:next,updated_at:new Date().toISOString()},{onConflict:"user_id"});
    if(saveError){setSymbols(symbols);setError("Could not update your watchlist. Check the wishlist column in Supabase.");}
  }

  const savedAssets=symbols.map(symbol=>assets.find(asset=>asset.symbol===symbol)??{symbol,price:0,change24h:0});
  return <main className="shell" style={{minHeight:"75vh",padding:"clamp(24px,5vw,64px)",maxWidth:1000,margin:"0 auto"}}>
    <Link href="/dashboard" className="cs-pill ghost" style={{display:"inline-flex",alignItems:"center",gap:8,textDecoration:"none"}}><ArrowLeft size={15}/> Market dashboard</Link>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:16,marginTop:28,flexWrap:"wrap"}}>
      <div><div className="eyebrow">PRIVATE MEMBER AREA</div><h1 style={{fontSize:"clamp(30px,4vw,44px)",margin:"8px 0"}}>My Watchlist</h1><p style={{opacity:.72}}>Your saved crypto assets, with current market prices.</p></div>
      <Bookmark size={28}/>
    </div>
    {error&&<div className="notice" role="alert" style={{marginTop:20}}>{error}</div>}
    {loading?<p style={{marginTop:24}}>Loading your watchlist…</p>:savedAssets.length===0?<section className="panel" style={{padding:28,marginTop:24}}><BookmarkCheck size={24}/><h2>Your watchlist is empty</h2><p style={{opacity:.72}}>Open the market dashboard and press the bookmark icon beside any asset to save it here.</p><Link href="/dashboard#markets" className="cs-pill white" style={{display:"inline-flex",marginTop:12,textDecoration:"none"}}>Explore markets</Link></section>:<section style={{display:"grid",gap:12,marginTop:24}}>{savedAssets.map(asset=><article className="panel" key={asset.symbol} style={{padding:18,display:"flex",alignItems:"center",gap:16,flexWrap:"wrap"}}><div style={{flex:1,minWidth:130}}><b>{label(asset.symbol)}</b><div className="muted">{asset.symbol}</div></div><div style={{minWidth:120}}><b>{asset.price?money(asset.price):"Price unavailable"}</b><div className={asset.change24h>=0?"positive":"negative"}>{asset.price?(asset.change24h>=0?"+":"")+asset.change24h.toFixed(2)+"%":"—"}</div></div><button className="icon-button" type="button" onClick={()=>remove(asset.symbol)} aria-label={"Remove "+label(asset.symbol)+" from watchlist"} title="Remove from watchlist"><Trash2 size={16}/></button></article>)}</section>}
  </main>;
}
