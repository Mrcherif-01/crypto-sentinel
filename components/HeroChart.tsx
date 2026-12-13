// Illustration for the hero: a price line drawing itself, then the forecast cone opening.
// Purely illustrative (no real stock, no real forecast), and labelled as such.
export default function HeroChart() {
  const pts: [number, number][] = [];
  let y = 210;
  let s = 7;
  for (let x = 20; x <= 400; x += 10) {
    s = (s * 9301 + 49297) % 233280;
    y += (s / 233280 - 0.56) * 26;
    y = Math.max(70, Math.min(250, y));
    pts.push([x, y]);
  }
  const d = pts.map(([x, yy], i) => `${i ? "L" : "M"}${x},${yy.toFixed(1)}`).join("");
  const [lx, ly] = pts.at(-1)!;
  return (
    <div className="ms-hero-visual">
      <svg viewBox="0 0 600 300" className="ms-hero-chart" role="img" aria-label="Illustration: a price line followed by a forecast range">
        <defs>
          <linearGradient id="hcFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#62e6b5" stopOpacity=".25" /><stop offset="1" stopColor="#62e6b5" stopOpacity="0" /></linearGradient>
        </defs>
        {[60, 120, 180, 240].map((g) => <line key={g} x1="10" x2="590" y1={g} y2={g} className="ms-hc-grid" />)}
        <rect x={lx} y="20" width={590 - lx} height="260" className="ms-hc-future" />
        <text x={(lx + 590) / 2} y="40" textAnchor="middle" className="ms-hc-label">NEXT 3 MONTHS</text>
        <path d={`${d}L${lx},290L20,290Z`} fill="url(#hcFill)" className="ms-hc-area" />
        <path d={d} className="ms-hc-line" pathLength={1} />
        <path d={`M${lx},${ly}L580,${ly - 95}L580,${ly + 30}Z`} className="ms-hc-cone" />
        <path d={`M${lx},${ly}L580,${ly - 40}`} className="ms-hc-mid" pathLength={1} />
        <circle cx={lx} cy={ly} r="5" className="ms-hc-dot" />
      </svg>
      <div className="ms-chip ms-chip-a"><b>▲ UP</b><span>2 of 2 AIs agree</span></div>
      <div className="ms-chip ms-chip-b"><b>✓ checked</b><span>every number verified</span></div>
      <div className="ms-chip ms-chip-c"><b>Gemini + Groq</b><span>vote in seconds</span></div>
      <p className="ms-hero-caption">Illustration only, not a real stock or forecast.</p>
    </div>
  );
}
