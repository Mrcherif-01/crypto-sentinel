"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { AuthChangeEvent, Session } from "@supabase/supabase-js";
import { Activity, Bell, Bookmark, House, Info, LineChart, Target, Wallet, UserRound, LogIn } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

const ITEMS = [
  { href: "/", label: "Home", icon: House, match: (p: string) => p === "/" },
  { href: "/dashboard", label: "Live crypto dashboard", short: "Crypto", icon: Activity, match: (p: string) => p.startsWith("/dashboard") },
  { href: "/stocks", label: "Stocks & AI forecast", short: "Stocks", icon: LineChart, match: (p: string) => p.startsWith("/stocks") },
  { href: "/track-record", label: "Track record", short: "Record", icon: Target, match: (p: string) => p.startsWith("/track-record") },
];

type AuthUserResult = { data: { user: { email: string | null } | null } };

function Mark() {
  return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" d="M3 13h4l2.5-6 4 11 2.5-5H21" /></svg>;
}

export default function SiteNav() {
  const path = usePathname() || "/";
  const [user, setUser] = useState<{email?: string} | null>(null);
  const [authReady, setAuthReady] = useState(false);

  useEffect(() => {
    let active = true;
    let client: ReturnType<typeof createClient>;
    try { client = createClient(); } catch { setAuthReady(true); return; }
    client.auth.getUser().then((result: AuthUserResult) => {
      if (active) {
        setUser(result.data.user ? { email: result.data.user.email ?? undefined } : null);
        setAuthReady(true);
      }
    }).catch(() => { if (active) setAuthReady(true); });
    const { data: { subscription } } = client.auth.onAuthStateChange((event: AuthChangeEvent, session: Session | null) => {
      if (active) setUser(session?.user ? { email: session.user.email ?? undefined } : null);
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  return <>
    <nav className="cs-rail" aria-label="Main">
      <Link href="/" className="cs-logo" aria-label="Crypto Sentinel home"><Mark /></Link>
      {ITEMS.map(({ href, label, icon: Icon, match }) => <Link key={href} href={href} className={"cs-rail-item" + (match(path) ? " on" : "")} aria-current={match(path) ? "page" : undefined}><Icon size={19} strokeWidth={1.7} aria-hidden /><span className="cs-tip">{label}</span></Link>)}
      {user && <Link href="/portfolio" className={"cs-rail-item" + (path.startsWith("/portfolio") ? " on" : "")}><Wallet size={19} strokeWidth={1.7}/><span className="cs-tip">My assets</span></Link>}
      <span className="cs-spacer" />
      <Link href="/about" className={"cs-rail-item" + (path.startsWith("/about") ? " on" : "")}><Info size={19} strokeWidth={1.7} aria-hidden /><span className="cs-tip">How it works</span></Link>
    </nav>
    <header className="cs-top">
      <Link href="/" className="cs-brand">Crypto Sentinel <span>/ markets</span></Link>
      <span className="cs-grow" />
      <span className="cs-live"><i className="cs-dot" />Live · crypto 24/7 · stocks delayed</span>
      {authReady && user && <>
        <Link className="cs-pill ghost cs-icon-pill" href="/watchlist" aria-label="Watchlist" title="Watchlist"><Bookmark size={17}/></Link>
        <Link className="cs-pill ghost cs-icon-pill" href="/alerts" aria-label="Price alerts" title="Price alerts"><Bell size={17}/></Link>
      </>}
      {authReady && (user
        ? <Link className="cs-pill ghost" href="/account"><UserRound size={15}/> My Account</Link>
        : <Link className="cs-pill ghost" href="/login"><LogIn size={15}/> Sign in</Link>)}
      <Link className="cs-pill white" href="/stocks">Explore<span className="cs-hide-m">&nbsp;markets</span></Link>
    </header>
    <nav className="cs-tabbar" aria-label="Main (mobile)">
      {ITEMS.map(({ href, label, short, icon: Icon, match }) => <Link key={href} href={href} className={match(path) ? "on" : ""} aria-label={label} aria-current={match(path) ? "page" : undefined}><Icon size={20} strokeWidth={1.7} aria-hidden /><span className="ms-sr">{short ?? label}</span></Link>)}
      {user && <Link href="/account" className={path.startsWith("/account") ? "on" : ""} aria-label="My Account"><UserRound size={20}/><span className="ms-sr">Account</span></Link>}
    </nav>
  </>;
}
