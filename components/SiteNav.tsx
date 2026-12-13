"use client";
// Site-wide navigation: a slim pill rail on the left (desktop), a top bar, and a floating tab bar (mobile).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, House, Info, LineChart, Target, Wallet } from "lucide-react";

const ITEMS = [
  { href: "/", label: "Home", icon: House, match: (p: string) => p === "/" },
  { href: "/dashboard", label: "Live crypto dashboard", short: "Crypto", icon: Activity, match: (p: string) => p.startsWith("/dashboard") },
  { href: "/stocks", label: "Stocks & AI forecast", short: "Stocks", icon: LineChart, match: (p: string) => p.startsWith("/stocks") },
  { href: "/track-record", label: "Track record", short: "Record", icon: Target, match: (p: string) => p.startsWith("/track-record") },
  { href: "/portfolio", label: "My assets", short: "Assets", icon: Wallet, match: (p: string) => p.startsWith("/portfolio") },
];

function Mark() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
      <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" d="M3 13h4l2.5-6 4 11 2.5-5H21" />
    </svg>
  );
}

export default function SiteNav() {
  const path = usePathname() || "/";
  return (
    <>
      <nav className="cs-rail" aria-label="Main">
        <Link href="/" className="cs-logo" aria-label="Crypto Sentinel home"><Mark /></Link>
        {ITEMS.map(({ href, label, icon: Icon, match }) => (
          <Link key={href} href={href} className={"cs-rail-item" + (match(path) ? " on" : "")} aria-current={match(path) ? "page" : undefined}>
            <Icon size={19} strokeWidth={1.7} aria-hidden />
            <span className="cs-tip">{label}</span>
          </Link>
        ))}
        <span className="cs-spacer" />
        <Link href="/about" className={"cs-rail-item" + (path.startsWith("/about") ? " on" : "")}>
          <Info size={19} strokeWidth={1.7} aria-hidden />
          <span className="cs-tip">How it works</span>
        </Link>
      </nav>

      <header className="cs-top">
        <Link href="/" className="cs-brand">Crypto Sentinel <span>/ markets</span></Link>
        <span className="cs-grow" />
        <span className="cs-live"><i className="cs-dot" />Live · crypto 24/7 · stocks delayed</span>
        <Link className="cs-pill ghost" href="/dashboard?signin=1">Sign in</Link>
        <Link className="cs-pill white" href="/stocks">Forecast<span className="cs-hide-m">&nbsp;a stock</span></Link>
      </header>

      <nav className="cs-tabbar" aria-label="Main (mobile)">
        {ITEMS.map(({ href, label, short, icon: Icon, match }) => (
          <Link key={href} href={href} className={match(path) ? "on" : ""} aria-label={label} aria-current={match(path) ? "page" : undefined}>
            <Icon size={20} strokeWidth={1.7} aria-hidden />
            <span className="ms-sr">{short ?? label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
