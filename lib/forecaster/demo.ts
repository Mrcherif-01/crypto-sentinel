// Offline demo: FAKE prices, a FAKE company story and FAKE "AIs", so the whole
// pipeline and the report page can be seen without network or API keys.
import type { CompanyText, Headline } from "./data/company";
import type { Bar, PriceHistory } from "./data/yahoo";
import type { LLM } from "./llm";

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
}

interface Scenario {
  name: string;
  drift: number;
  views: { model: string; direction: string; confidence: number; move: [number, number]; drivers: string[]; risks: string[]; summary: string }[];
  headlines: string[];
}

const SCENARIOS: Scenario[] = [
  {
    name: "Demo Motors (fake company)",
    drift: 0.02,
    headlines: ["Demo Motors raises full-year sales guidance", "Demo Motors plans new battery plant for 2027"],
    views: [
      { model: "demo:gemini", direction: "up", confidence: 0.62, move: [2, 12], summary: "Sales are growing and the company just raised its targets.", drivers: ["Company raised its sales forecast in November", "New battery plant should cut costs from 2027", "Shares have climbed steadily for a year"], risks: ["Car demand could slow in a recession"] },
      { model: "demo:groq", direction: "up", confidence: 0.55, move: [0, 9], summary: "Momentum and good news point up.", drivers: ["Raised guidance", "Strong 12-month trend"], risks: ["Price already near record high"] },
      { model: "demo:mistral", direction: "stable", confidence: 0.4, move: [-3, 4], summary: "Good news may already be in the price.", drivers: ["Stock near all-time high"], risks: ["Could break out if results beat"] },
    ],
  },
  {
    name: "Demo Foods (fake company)",
    drift: -0.02,
    headlines: ["Demo Foods warns of weaker margins", "Demo Foods CEO steps down"],
    views: [
      { model: "demo:gemini", direction: "down", confidence: 0.58, move: [-12, -2], summary: "Profits are under pressure and the boss is leaving.", drivers: ["Company warned profits will shrink", "CEO left suddenly in October", "Shares falling since spring"], risks: ["A takeover offer could lift the price"] },
      { model: "demo:groq", direction: "down", confidence: 0.5, move: [-8, 1], summary: "Bad news and a falling trend.", drivers: ["Margin warning", "Negative momentum"], risks: ["Already cheap vs history"] },
      { model: "demo:mistral", direction: "down", confidence: 0.45, move: [-6, 2], summary: "Uncertainty until a new CEO is named.", drivers: ["Leadership change"], risks: ["New CEO could reassure investors"] },
    ],
  },
  {
    name: "Demo Utilities (fake company)",
    drift: 0.0,
    headlines: ["Demo Utilities confirms dividend", "Demo Utilities wins regional contract"],
    views: [
      { model: "demo:gemini", direction: "stable", confidence: 0.55, move: [-2, 3], summary: "A steady business with no big news coming.", drivers: ["Regulated income, few surprises", "Dividend confirmed", "Price has moved sideways for 2 years"], risks: ["Interest rate changes move utility stocks"] },
      { model: "demo:groq", direction: "stable", confidence: 0.5, move: [-3, 3], summary: "Low volatility, flat trend.", drivers: ["Flat momentum"], risks: ["Rate cut could lift it"] },
      { model: "demo:mistral", direction: "up", confidence: 0.35, move: [-1, 5], summary: "New contract adds a little growth.", drivers: ["New regional contract"], risks: ["Small impact"] },
    ],
  },
];

function scenarioFor(symbol: string): Scenario {
  const fixed = ["DEMO-A", "DEMO-B", "DEMO-C"].indexOf(symbol);
  if (fixed >= 0) return SCENARIOS[fixed];
  const n = [...symbol].reduce((a, c) => a + c.charCodeAt(0), 0);
  return SCENARIOS[n % SCENARIOS.length];
}

/** Symbols the demo uses by default: one up, one down, one stable. */
export const DEMO_SYMBOLS = ["DEMO-A", "DEMO-B", "DEMO-C"];

export function demoPrices(symbol = "DEMO"): PriceHistory {
  const sc = scenarioFor(symbol);
  const r = rng(symbol.length * 97 + 42);
  const monthly: Bar[] = [];
  let p = 10;
  for (let i = 0; i < 25 * 12; i++) {
    const d = new Date(Date.UTC(2001, 11 + i, 1));
    const recent = i >= 25 * 12 - 18; // the scenario's trend shows in the last 18 months
    p *= 1 + (recent ? sc.drift : 0.006) + (r() - 0.5) * (recent ? 0.03 : 0.12);
    monthly.push({ date: d.toISOString().slice(0, 10), close: p, high: p * 1.05, low: p * 0.95, volume: 1e6 });
  }
  const daily: Bar[] = [];
  let q = p;
  q = p / (1 + sc.drift) ** 24; // start two years back so the daily path ends near the monthly one
  for (let i = 0; i < 504; i++) {
    q *= 1 + sc.drift / 21 + (r() - 0.5) * 0.034;
    daily.push({ date: new Date(Date.UTC(2024, 11, 10) + i * 1.45 * 864e5).toISOString().slice(0, 10), close: q, high: q * 1.008, low: q * 0.992, volume: 1e5 * (1 + r()) });
  }
  return { symbol, name: sc.name, currency: "EUR", exchange: "Demo Exchange", firstTradeDate: "2001-12-03", monthly, daily };
}

export function demoCompany(symbol = "DEMO"): CompanyText {
  const name = scenarioFor(symbol).name;
  const para = (y: number) => `In ${y}, ${name} ${["opened a factory", "acquired a rival", "launched a product line", "faced a lawsuit", "changed CEO"][y % 5]}.`;
  const text = Array.from({ length: 400 }, (_, i) => para(1990 + (i % 36))).join("\n\n");
  return { source: "demo", title: name, text };
}

export function demoHeadlines(symbol = "DEMO"): Headline[] {
  return scenarioFor(symbol).headlines.map((title, i) => ({ title, date: `2026-1${1 - i}-0${i + 2}`, link: "" }));
}

/** Simple letter logo as an inline SVG (demo companies have no real logo). */
export function demoLogo(symbol = "DEMO"): string {
  const name = scenarioFor(symbol).name;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" rx="14" fill="#6941c6"/><text x="32" y="42" font-family="Arial" font-size="28" font-weight="700" fill="#fff" text-anchor="middle">${name.split(" ")[1][0]}</text></svg>`;
  return "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
}

/** Fake AIs. They read the real numbers from the prompt, so their evidence passes the fact check. */
export function demoLLMs(symbol = "DEMO"): LLM[] {
  const sc = scenarioFor(symbol);
  return sc.views.map((v, k) => ({
    name: v.model,
    async chat(messages, opts) {
      const prompt = messages.map((m) => m.content).join("\n");
      if (!opts?.json) return `2001 - Listed on Demo Exchange.\n2015 - Acquired a rival.\nAnnounced plans: see headlines.`;
      if (prompt.includes("ANALYST VIEWS")) {
        const [p0, a50, a200] = prompt.match(/Price ([\d.]+)[\s\S]*?50-day average ([\d.]+), 200-day average ([\d.]+)/)?.slice(1) ?? [];
        const [rs] = prompt.match(/RSI\(14\) ([\d.]+)/)?.slice(1) ?? [];
        return JSON.stringify({
          plain: `${sc.views[0].summary} Most of the AIs expect the share price to ${{ up: "rise", down: "fall", stable: "move sideways" }[sc.views[0].direction as "up"]} over the next 3 months, but nobody can promise that.`,
          trader: `Price ${p0} against a 50-day average of ${a50} and a 200-day average of ${a200}, RSI ${rs}. The 200-day average (${a200}) is the line to watch.`,
        });
      }
      const grab = (re: RegExp) => prompt.match(re)?.slice(1) ?? [];
      const [rsi] = grab(/RSI\(14\) ([\d.]+)/);
      const [s50, s200] = grab(/50-day average ([\d.]+), 200-day average ([\d.]+)/);
      const [lo, hi] = grab(/52-week range ([\d.]+)-([\d.]+)/);
      const reasons = [
        { point: v.drivers[0], evidence: sc.headlines[0] },
        s50 ? { point: v.direction === "down" ? "Price trend is weak" : "Price trend is supportive", evidence: `50-day average ${s50} vs 200-day average ${s200}` } : null,
        rsi ? { point: "Momentum reading", evidence: `RSI(14) ${rsi}` } : null,
        ...v.drivers.slice(1).map((p) => ({ point: p, evidence: "" })),
      ].filter(Boolean);
      return "```json\n" + JSON.stringify({
        direction: v.direction,
        confidence: v.confidence,
        expected_move_pct: v.move,
        headline: v.summary,
        reasons: k === 0 ? reasons : reasons.slice(0, 3),
        bull_case: v.direction === "down" ? v.risks[0] : `Breaks above the 52-week high of ${hi}.`,
        bear_case: v.direction === "down" ? `Falls back toward the 52-week low of ${lo}.` : v.risks[0],
        catalysts: sc.headlines,
        support: lo ? Number(lo) : null,
        resistance: hi ? Number(hi) : null,
        invalidation: s200 ? `A close ${v.direction === "down" ? "back above" : "below"} the 200-day average (${s200})` : "A sharp market sell-off",
      }) + "\n```";
    },
  }));
}
