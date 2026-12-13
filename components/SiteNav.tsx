import Link from "next/link";
import { Activity, BookOpen, LineChart, Sparkles, Target, Wallet } from "lucide-react";

export default function SiteNav(){
  return <header className="site-nav">
    <Link href="/" className="site-nav-brand"><span className="site-nav-mark"><Activity size={17}/></span><span>CRYPTO<span>SENTINEL</span></span></Link>
    <nav aria-label="Main navigation">
      <Link href="/">Dashboard</Link>
      <Link href="/stocks"><LineChart size={14}/> Stocks & forecast</Link>
      <Link href="/track-record"><Target size={14}/> Track record</Link>
      <Link href="/welcome"><Sparkles size={14}/> Discover</Link>
      <Link href="/about"><BookOpen size={14}/> Platform</Link>
      <Link href="/portfolio"><Wallet size={14}/> My Assets</Link>
    </nav>
    <Link href="/about#features" className="site-nav-cta">Explore platform <span>↗</span></Link>
  </header>;
}
