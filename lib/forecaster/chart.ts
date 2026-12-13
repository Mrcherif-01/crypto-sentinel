// Inline SVG charts (no library, works offline in any browser).
//  - priceChart: last year of daily prices, 50/200-day averages, support/resistance,
//    and the forecast zone: the AIs' expected range plus the normal volatility cone.
//  - lifetimeChart: the whole price history since listing, log scale.
import { smaSeries } from "./indicators";

export interface PriceChartInput {
  daily: { date: string; close: number }[];
  horizonMonths: number;
  expectedMovePct: [number, number] | null;
  annualVolPct: number;
  support: number | null;
  resistance: number | null;
  color: string;
  currency: string;
}

const fmt = (x: number) => (x >= 1000 ? x.toFixed(0) : x >= 100 ? x.toFixed(1) : x.toFixed(2));
const addMonths = (iso: string, m: number) => {
  const d = new Date(iso);
  d.setUTCMonth(d.getUTCMonth() + m);
  return d.toISOString().slice(0, 10);
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function priceChart(p: PriceChartInput, w = 640, h = 260): string {
  const all = p.daily.map((d) => d.close);
  const s50 = smaSeries(all, 50);
  const s200 = smaSeries(all, 200);
  const n = Math.min(252, p.daily.length);
  const off = p.daily.length - n;
  const closes = all.slice(off);
  const ma50 = s50.slice(off);
  const ma200 = s200.slice(off);
  const last = closes[n - 1];
  const fwd = Math.round(p.horizonMonths * 21); // trading days ahead
  const total = n - 1 + fwd;

  const sigma = (t: number) => (p.annualVolPct / 100) * Math.sqrt(t / 252);
  const coneHi = (t: number) => last * Math.exp(sigma(t));
  const coneLo = (t: number) => last * Math.exp(-sigma(t));
  const [eLo, eHi] = p.expectedMovePct ?? [0, 0];
  const tgtLo = last * (1 + eLo / 100);
  const tgtHi = last * (1 + eHi / 100);

  const vals = [...closes, ...(ma200.filter((x) => x != null) as number[]), coneHi(fwd), coneLo(fwd), tgtLo, tgtHi];
  if (p.support) vals.push(p.support);
  if (p.resistance) vals.push(p.resistance);
  let lo = Math.min(...vals);
  let hi = Math.max(...vals);
  const pad = (hi - lo) * 0.06 || 1;
  lo -= pad;
  hi += pad;

  const L = 8, R = 58, T = 12, B = 26;
  const X = (i: number) => L + (i / total) * (w - L - R);
  const Y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (h - T - B);
  const path = (arr: (number | null)[]) =>
    arr.reduce((acc, v, i) => (v == null ? acc : acc + `${acc && arr[i - 1] != null ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`), "");

  const area = `${path(closes)}L${X(n - 1).toFixed(1)},${h - B}L${X(0).toFixed(1)},${h - B}Z`;

  // Volatility cone (what a normal move looks like) and AI range (what the AIs expect).
  const steps = 24;
  const ptsHi: string[] = [];
  const ptsLo: string[] = [];
  for (let k = 0; k <= steps; k++) {
    const t = (k / steps) * fwd;
    ptsHi.push(`${X(n - 1 + t).toFixed(1)},${Y(coneHi(t)).toFixed(1)}`);
    ptsLo.push(`${X(n - 1 + t).toFixed(1)},${Y(coneLo(t)).toFixed(1)}`);
  }
  const cone = `M${ptsHi.join("L")}L${ptsLo.reverse().join("L")}Z`;
  const ai = p.expectedMovePct
    ? `<path d="M${X(n - 1)},${Y(last)}L${X(total)},${Y(tgtHi)}L${X(total)},${Y(tgtLo)}Z" fill="${p.color}" fill-opacity=".22" stroke="${p.color}" stroke-width="1.2" stroke-dasharray="4 3"/>
       <line x1="${X(n - 1)}" y1="${Y(last)}" x2="${X(total)}" y2="${Y((tgtLo + tgtHi) / 2)}" stroke="${p.color}" stroke-width="2"/>
       <text x="${X(total) + 4}" y="${Y(tgtHi) + 4}" class="lab" fill="${p.color}">${fmt(tgtHi)}</text>
       <text x="${X(total) + 4}" y="${Y(tgtLo) + 4}" class="lab" fill="${p.color}">${fmt(tgtLo)}</text>`
    : "";

  const level = (v: number | null, name: string) =>
    v == null || v < lo || v > hi
      ? ""
      : `<line x1="${L}" x2="${X(total)}" y1="${Y(v)}" y2="${Y(v)}" class="lvl"/><text x="${L + 2}" y="${Y(v) - 3}" class="lab muted">${name} ${fmt(v)}</text>`;

  const ticks = [lo + pad, (lo + hi) / 2, hi - pad].map((v) => `<text x="${w - R + 4}" y="${Y(v) + 4}" class="lab muted">${fmt(v)}</text>`).join("");
  const d0 = p.daily[off].date;
  const dN = p.daily.at(-1)!.date;
  const dF = addMonths(dN, p.horizonMonths);

  return `<svg viewBox="0 0 ${w} ${h}" class="chart" role="img" aria-label="Price over the last year and forecast range">
<defs><linearGradient id="g${p.color.replace(/\W/g, "")}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.color}" stop-opacity=".18"/><stop offset="1" stop-color="${p.color}" stop-opacity="0"/></linearGradient></defs>
<rect x="${X(n - 1)}" y="${T}" width="${X(total) - X(n - 1)}" height="${h - T - B}" class="future"/>
<text x="${(X(n - 1) + X(total)) / 2}" y="${T + 11}" text-anchor="middle" class="lab muted">next ${p.horizonMonths} months</text>
${level(p.support, "support")}${level(p.resistance, "resistance")}
<path d="${cone}" class="cone"/>
<path d="${area}" fill="url(#g${p.color.replace(/\W/g, "")})"/>
<path d="${path(ma200)}" class="ma200"/><path d="${path(ma50)}" class="ma50"/>
<path d="${path(closes)}" fill="none" stroke="${p.color}" stroke-width="1.8"/>
${ai}
<circle cx="${X(n - 1)}" cy="${Y(last)}" r="3.5" fill="${p.color}"/>
${ticks}
<text x="${L}" y="${h - 8}" class="lab muted">${esc(d0)}</text>
<text x="${X(n - 1)}" y="${h - 8}" text-anchor="middle" class="lab muted">today</text>
<text x="${X(total)}" y="${h - 8}" text-anchor="end" class="lab muted">${esc(dF)}</text>
</svg>
<div class="legend"><span><i style="background:${p.color}"></i>price</span><span><i class="l50"></i>50-day avg</span><span><i class="l200"></i>200-day avg</span><span><i class="lcone"></i>normal swing (±1σ)</span>${p.expectedMovePct ? `<span><i style="background:${p.color};opacity:.35"></i>AI expected range</span>` : ""}<span class="muted">${esc(p.currency)}</span></div>`;
}

export function lifetimeChart(monthly: { date: string; close: number }[], color: string, w = 640, h = 90): string {
  const pts = monthly.filter((m) => m.close > 0);
  if (pts.length < 3) return "";
  const lv = pts.map((m) => Math.log(m.close));
  const lo = Math.min(...lv);
  const hi = Math.max(...lv);
  const X = (i: number) => 4 + (i / (pts.length - 1)) * (w - 8);
  const Y = (v: number) => 6 + (1 - (v - lo) / (hi - lo || 1)) * (h - 24);
  const line = lv.map((v, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join("");
  const mult = pts.at(-1)!.close / pts[0].close;
  return `<svg viewBox="0 0 ${w} ${h}" class="chart life" role="img" aria-label="Whole price history">
<path d="${line}L${X(pts.length - 1)},${h - 18}L4,${h - 18}Z" fill="${color}" fill-opacity=".10"/>
<path d="${line}" fill="none" stroke="${color}" stroke-width="1.3"/>
<text x="4" y="${h - 4}" class="lab muted">${esc(pts[0].date.slice(0, 4))}</text>
<text x="${w / 2}" y="${h - 4}" text-anchor="middle" class="lab muted">whole history, log scale: ×${mult >= 10 ? Math.round(mult).toLocaleString("en-US") : mult.toFixed(1)} since listing</text>
<text x="${w - 4}" y="${h - 4}" text-anchor="end" class="lab muted">${esc(pts.at(-1)!.date.slice(0, 4))}</text>
</svg>`;
}
