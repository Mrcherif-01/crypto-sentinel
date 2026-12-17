"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, Bell, LogOut, ShieldCheck, UserRound, Wallet, Bookmark } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type AccountProfile = { display_name: string | null; avatar_url: string | null };
export default function AccountPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const supabase = createClient();
        const { data: { user }, error: authError } = await supabase.auth.getUser();
        if (authError || !user) { router.replace("/login?next=/account"); return; }
        if (!active) return;
        setEmail(user.email ?? "");
        const { data, error: profileError } = await supabase.from("profiles").select("display_name,avatar_url").eq("id", user.id).maybeSingle();
        if (profileError) throw profileError;
        if (active) setProfile(data);
      } catch (reason) {
        const message =
          reason && typeof reason === "object" && "message" in reason && typeof reason.message === "string"
            ? reason.message
            : reason instanceof Error
              ? reason.message
              : "Unable to load your account. Please refresh and try again.";
        if (active) setError(message);
      } finally { if (active) setLoading(false); }
    }
    load();
    return () => { active = false; };
  }, [router]);

  async function signOut() {
    setBusy(true); setError("");
    try {
      const supabase = createClient();
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      router.replace("/");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not sign out.");
      setBusy(false);
    }
  }

  const displayName = profile?.display_name || email.split("@")[0] || "Member";
  return <main className="shell" style={{minHeight:"80vh",padding:"clamp(24px,5vw,64px)",maxWidth:1100,margin:"0 auto"}}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:16,flexWrap:"wrap"}}>
      <div><div className="eyebrow">PRIVATE MEMBER AREA</div><h1 style={{fontSize:"clamp(32px,5vw,52px)",margin:"10px 0"}}>My Account</h1><p style={{opacity:.7}}>Your personal Crypto Sentinel workspace.</p></div>
      <button className="primary-button" onClick={signOut} disabled={busy || loading}><LogOut size={16}/>{busy?"Signing out…":"Sign out"}</button>
    </div>
    {error && <div className="notice" role="alert" style={{marginTop:24}}>{error}</div>}
    {loading ? <p style={{marginTop:32}}>Loading your personal workspace…</p> : <section style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:16,marginTop:32}}>
      <article className="panel" style={{padding:24,gridColumn:"1/-1"}}>
        <div style={{display:"flex",alignItems:"center",gap:16}}><div style={{width:54,height:54,borderRadius:16,display:"grid",placeItems:"center",background:"rgba(255,145,77,.12)",color:"#ffad70"}}><UserRound size={25}/></div><div><div className="eyebrow">SIGNED IN AS</div><h2 style={{margin:"5px 0"}}>{displayName}</h2><p style={{margin:0,opacity:.7}}>{email}</p></div></div>
        <p style={{marginTop:20,opacity:.75}}>Your account profile is linked to your own authenticated user ID. Personal data is protected by Supabase Row Level Security.</p>
      </article>
      <Link href="/dashboard" className="panel" style={{padding:22,textDecoration:"none",color:"inherit"}}><Activity size={22}/><h3>Market dashboard</h3><p style={{opacity:.7}}>Explore market data and intelligence.</p></Link>
      <Link href="/portfolio" className="panel" style={{padding:22,textDecoration:"none",color:"inherit"}}><Wallet size={22}/><h3>My portfolio</h3><p style={{opacity:.7}}>Manage your personal asset positions.</p></Link>
      <Link href="/stocks" className="panel" style={{padding:22,textDecoration:"none",color:"inherit"}}><ShieldCheck size={22}/><h3>AI forecasts</h3><p style={{opacity:.7}}>Open member market analysis.</p></Link>
      <article className="panel" style={{padding:22}}><Bookmark size={22}/><h3>Watchlist</h3><p style={{opacity:.7}}>Your watchlist space is ready for the next workspace migration.</p></article>
      <article className="panel" style={{padding:22}}><Bell size={22}/><h3>Price alerts</h3><p style={{opacity:.7}}>Your personal alert center will be connected to the new alerts table.</p></article>
    </section>}
  </main>;
}
