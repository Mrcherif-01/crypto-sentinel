"use client";
// Live pieces of the landing page. Every number here comes from the site's own APIs
// (Binance for crypto, Yahoo Finance for stocks, the public track record), never from a mockup.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import Sparkline from "./Sparkline";
import { useQuotes } from "./useQuotes";
import { DEFAULT_STOCKS, REGIONS, formatMoney } from "@/lib/stocks";

const pct = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? "—" : `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`);

/* ---------- reveal on scroll ---------- */
export function Reveal() {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>(".rv"));
    if (!("IntersectionObserver" in window)) {
      els.forEach((e) => e.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }),
      { rootMargin: "0px 0px -8% 0px" },
    );
    els.forEach((e) => io.observe(e));
    // pointer-following light on glass cards
    const move = (ev: PointerEvent) => {
      const el = (ev.target as HTMLElement | null)?.closest?.<HTMLElement>(".glass");
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${ev.clientX - r.left}px`);
      el.style.setProperty("--my", `${ev.clientY - r.top}px`);
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => { io.disconnect(); window.removeEventListener("pointermove", move); };
  }, []);
  return null;
}

/* ---------- live BTC label that sits next to the 3D coin ---------- */
type Coin = { symbol: string; price: number; change24h: number };
function useCrypto() {
  const [items, setItems] = useState<Coin[]>([]);
  useEffect(() => {
    let live = true;
    const load = () =>
      fetch("/api/market", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => { if (live && Array.isArray(d?.items)) setItems(d.items); })
        .catch(() => {});
    load();
    const id = setInterval(load, 30_000);
    return () => { live = false; clearInterval(id); };
  }, []);
  return items;
}

export function CoinLabel() {
  const items = useCrypto();
  const btc = items.find((a) => a.symbol === "BTCUSDT");
  return (
    <Link href="/dashboard#markets" className="lp-coin-label" aria-label="Bitcoin live price, open the crypto dashboard">
      <span className="lp-coin-tag"><i className="cs-dot" /> Bitcoin · live</span>
      <b>{btc ? formatMoney(btc.price, "USD") : "—"}</b>
      <span className={"mono " + ((btc?.change24h ?? 0) >= 0 ? "up" : "down")}>{btc ? pct(btc.change24h) + " 24h" : "connecting…"}</span>
      <small>Scroll: the coin turns with the page</small>
    </Link>
  );
}

/* ---------- top mover (orange card) ---------- */
export function TopMover() {
  const { items } = useQuotes();
  const top = useMemo(
    () => items.filter((q) => q.changePct != null).sort((a, b) => Math.abs(b.changePct!) - Math.abs(a.changePct!))[0],
    [items],
  );
  const name = top ? DEFAULT_STOCKS.find((d) => d.symbol === top.symbol)?.name ?? top.name : "";
  return (
    <Link href={top ? "/stocks/" + encodeURIComponent(top.symbol) : "/stocks"} className="lp-mover">
      <span className="lp-mover-open" aria-hidden><ArrowUpRight size={16} /></span>
      <div className="lp-tag">Biggest move today · featured stocks</div>
      <div className="lp-mover-row"><span className="lp-mover-tk">{top ? top.symbol : "Loading"}</span></div>
      <div className="lp-mover-name">{name || " "}</div>
      <div className="lp-mover-chg">{top ? pct(top.changePct) : "…"}</div>
      <div className="lp-mover-px mono">{top ? formatMoney(top.price, top.currency) + " · " + top.exchange : " "}</div>
      {top && top.spark.length > 1 && <span className="lp-mover-spark"><Sparkline values={top.spark} up width={130} height={44} /></span>}
    </Link>
  );
}

/* ---------- crypto chart card ---------- */
const PAIRS = ["BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT", "XRPUSDT", "ADAUSDT"];
export function CryptoCard() {
  const items = useCrypto();
  const [sel, setSel] = useState("BTCUSDT");
  const [pts, setPts] = useState<{ t: number; p: number }[]>([]);
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let live = true;
    setPts([]);
    fetch("/api/klines?symbol=" + sel, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (live && Array.isArray(d?.candles)) setPts(d.candles.map((c: { time: number; close: string | number }) => ({ t: c.time, p: Number(c.close) }))); })
      .catch(() => {});
    return () => { live = false; };
  }, [sel]);
  const a = items.find((x) => x.symbol === sel);
  const W = 600, H = 170;
  const lo = Math.min(...pts.map((x) => x.p)), hi = Math.max(...pts.map((x) => x.p));
  const X = (i: number) => (i / Math.max(1, pts.length - 1)) * W;
  const Y = (p: number) => H - 8 - ((p - lo) / (hi - lo || 1)) * (H - 24);
  const d = pts.map((x, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(x.p).toFixed(1)}`).join("");
  const hi_ = hover ?? pts.length - 1;
  const hp = pts[hi_];
  return (
    <article className="glass lp-card lp-crypto rv">
      <h3>Crypto, live from Binance <span className="cs-seg">{PAIRS.map((p) => <button key={p} className={p === sel ? "on" : ""} onClick={() => setSel(p)}>{p.replace("USDT", "")}</button>)}</span></h3>
      <div className="lp-sub">Last 36 hours · hourly candles</div>
      <div className="lp-big">{a ? formatMoney(a.price, "USD") : "—"}<small className={(a?.change24h ?? 0) >= 0 ? "up" : "down"}>{a ? pct(a.change24h) : ""}</small></div>
      <div
        className="lp-chart"
        ref={box}
        onPointerMove={(e) => {
          const r = box.current?.getBoundingClientRect();
          if (!r || pts.length < 2) return;
          setHover(Math.max(0, Math.min(pts.length - 1, Math.round(((e.clientX - r.left) / r.width) * (pts.length - 1)))));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {pts.length > 1 ? (
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-label={`${sel} price, last 36 hours`}>
            <defs><linearGradient id="lpfill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#F3D46B" stopOpacity=".22" /><stop offset="1" stopColor="#F3D46B" stopOpacity="0" /></linearGradient></defs>
            {[0.25, 0.5, 0.75].map((g) => <line key={g} x1="0" x2={W} y1={H * g} y2={H * g} stroke="rgba(255,232,210,.07)" strokeDasharray="2 6" />)}
            <path d={`${d}L${W},${H}L0,${H}Z`} fill="url(#lpfill)" />
            <path d={d} fill="none" stroke="#F3D46B" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
            {hp && <line x1={X(hi_)} x2={X(hi_)} y1="0" y2={H} stroke="rgba(246,240,232,.25)" vectorEffect="non-scaling-stroke" />}
          </svg>
        ) : <div className="lp-chart-empty">Loading chart…</div>}
        {hp && <span className="lp-tip" style={{ left: `${Math.min(88, Math.max(12, (hi_ / Math.max(1, pts.length - 1)) * 100))}%` }}>{new Date(hp.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {formatMoney(hp.p, "USD")}</span>}
      </div>
      <Link className="lp-more" href="/dashboard">Open the full crypto dashboard <ArrowUpRight size={16} /></Link>
    </article>
  );
}

/* ---------- track record card ---------- */
type Stats = { tracked: number; pending: number; scored: number; nextDue: string | null; demo?: boolean; groups?: Record<string, { n: number; predictors: { kind: string; ratePct: number; right: number; total: number }[] }> };
export function TrackCard() {
  const [s, setS] = useState<Stats | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch("/api/track/stats").then((r) => (r.ok ? r.json() : Promise.reject())).then(setS).catch(() => setFailed(true));
  }, []);
  const ai = s?.groups?.all?.predictors.find((p) => p.kind === "ai");
  const rate = ai && ai.total ? ai.ratePct : null;
  const C = 2 * Math.PI * 46;
  return (
    <article className="glass lp-card lp-track rv">
      <h3>Track record<span className="lp-sub mono">{s?.demo ? "DEMO DATA" : "scored in public"}</span></h3>
      <div className="lp-ringbox">
        <svg width="112" height="112" viewBox="0 0 112 112" aria-hidden>
          <circle cx="56" cy="56" r="46" fill="none" stroke="rgba(255,232,210,.1)" strokeWidth="8" />
          <circle cx="56" cy="56" r="46" fill="none" stroke="#FF7A1F" strokeWidth="8" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - (rate ?? 0) / 100)} transform="rotate(-90 56 56)" />
          <text x="56" y="62" textAnchor="middle" className="lp-ring-num">{rate != null ? Math.round(rate) + "%" : s ? s.tracked : "–"}</text>
        </svg>
        <p>
          {failed ? "The track record is unavailable right now."
            : !s ? "Loading the public record…"
            : rate != null ? <>The AI called <b>{ai!.right} of {ai!.total}</b> scored forecasts right. Every result, good or bad, stays on the page.</>
            : <><b>{s.tracked}</b> forecasts saved, <b>{s.pending}</b> waiting for their end date.{s.nextDue ? <> First results due <b>{s.nextDue}</b>.</> : null} Wins and losses will both be shown.</>}
        </p>
      </div>
      <Link className="lp-more" href="/track-record">See every scored forecast <ArrowUpRight size={16} /></Link>
    </article>
  );
}

/* ---------- live board ---------- */
export function LiveBoard() {
  const { items, demo, loading } = useQuotes();
  const [region, setRegion] = useState<(typeof REGIONS)[number] | "All">("All");
  const rows = DEFAULT_STOCKS.filter((d) => region === "All" || d.region === region).slice(0, region === "All" ? 8 : 8);
  return (
    <div className="glass lp-board rv">
      <div className="lp-board-bar">
        <span className="cs-live"><i className="cs-dot" />{demo ? "Demo prices (no live feed)" : "Yahoo Finance · may be delayed 15–20 min"}</span>
        <span className="cs-seg">{(["All", ...REGIONS] as const).map((r) => <button key={r} className={r === region ? "on" : ""} onClick={() => setRegion(r)}>{r === "Asia & rest of world" ? "Asia & more" : r === "United States" ? "US" : r}</button>)}</span>
      </div>
      <div className="lp-row-h"><span>Company</span><span>Price</span><span>Today</span><span className="cs-hide-m">Last month</span><span /></div>
      {rows.map((d) => {
        const q = items.find((x) => x.symbol === d.symbol);
        const up = (q?.changePct ?? 0) >= 0;
        return (
          <Link key={d.symbol} href={"/stocks/" + encodeURIComponent(d.symbol)} className="lp-row">
            <span className="lp-co"><span className="lp-logo">{d.name.slice(0, 1)}</span><span><b>{d.name}</b><small>{d.symbol} · {q?.exchange || d.region}</small></span></span>
            <span className="lp-px mono">{q ? formatMoney(q.price, q.currency) : loading ? "…" : "—"}</span>
            <span className={"lp-chg mono " + (up ? "up" : "down")}>{q ? pct(q.changePct) : ""}</span>
            <span className="lp-spw">{q && q.spark.length > 1 ? <Sparkline values={q.spark} up={(q.spark.at(-1) ?? 0) >= (q.spark[0] ?? 0)} width={200} height={36} /> : null}</span>
            <span className="lp-fc">Forecast <ArrowRight size={15} /></span>
          </Link>
        );
      })}
    </div>
  );
}
