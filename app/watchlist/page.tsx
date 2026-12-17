"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Bookmark, ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type AuthUserResult = { data: { user: { id: string } | null }; error: { message: string } | null };

export default function WatchlistPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    let active = true;
    createClient().auth.getUser().then((result: AuthUserResult) => {
      const { data, error } = result;
      if (!active) return;
      if (error || !data.user) router.replace("/login?next=/watchlist");
      else setChecking(false);
    }).catch(() => router.replace("/login?next=/watchlist"));
    return () => { active = false; };
  }, [router]);
  return <main className="shell" style={{minHeight:"75vh",padding:"clamp(24px,5vw,64px)",maxWidth:1000,margin:"0 auto"}}>
    <Link href="/account" className="cs-pill ghost" style={{display:"inline-flex",alignItems:"center",gap:8,textDecoration:"none"}}><ArrowLeft size={15}/> My Account</Link>
    <section className="panel" style={{marginTop:28,padding:32}}>
      <Bookmark size={26}/>
      <div className="eyebrow" style={{marginTop:18}}>PRIVATE MEMBER AREA</div>
      <h1 style={{fontSize:"clamp(30px,4vw,44px)",margin:"8px 0"}}>Watchlist</h1>
      <p style={{opacity:.72}}>{checking ? "Checking your session…" : "Your personal watchlist will appear here. The header shortcut is in place; asset management will be connected in the next data-layer step."}</p>
    </section>
  </main>;
}
